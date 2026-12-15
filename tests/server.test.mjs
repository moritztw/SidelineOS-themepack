import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import { erstelleThemePackBackendPlugin } from '../dist/server.js';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');

/**
 * Leichtgewichtiger In-Memory-Mock für `PluginDbScope`, der genau die SQL-Statements
 * von `src/server/catalogSync.ts` abbildet.
 */
function erstelleMockDb() {
  const sources = new Map();
  const cachedThemes = new Map(); // key: `${sourceId}:${themeId}`

  return {
    schema: 'plugin_themepack',
    sources,
    cachedThemes,
    async query(sqlRaw, params = []) {
      const sql = sqlRaw.replace(/\s+/g, ' ').trim();

      // INSERT INTO theme_catalog_sources ... ON CONFLICT (id)
      if (sql.startsWith('INSERT INTO theme_catalog_sources') && sql.includes('ON CONFLICT (id)')) {
        const [id, label, url, ttl, legacyUrl] = params;
        const existing = sources.get(id);
        if (!existing) {
          sources.set(id, {
            id,
            label,
            url,
            kind: 'official',
            enabled: true,
            cache_ttl_minutes: ttl,
            etag: null,
            last_fetched_at: null,
            last_error: null,
            cached_catalog_json: null,
            created_at: new Date('2026-12-01T00:00:00.000Z').toISOString(),
          });
        } else if (legacyUrl && existing.url === legacyUrl) {
          existing.url = url;
          existing.etag = null;
        }
        return { rows: [] };
      }

      // INSERT INTO theme_catalog_sources ... RETURNING
      if (sql.startsWith('INSERT INTO theme_catalog_sources') && sql.includes('RETURNING')) {
        const [id, label, url, enabled, ttl] = params;
        const row = {
          id,
          label,
          url,
          kind: 'custom',
          enabled,
          cache_ttl_minutes: ttl,
          etag: null,
          last_fetched_at: null,
          last_error: null,
          cached_catalog_json: null,
          created_at: new Date().toISOString(),
        };
        sources.set(id, row);
        return { rows: [{ ...row }] };
      }

      // SELECT id FROM theme_catalog_sources WHERE url = $1
      if (sql === 'SELECT id FROM theme_catalog_sources WHERE url = $1') {
        const found = Array.from(sources.values()).filter((s) => s.url === params[0]);
        return { rows: found.map((s) => ({ id: s.id })) };
      }

      // SELECT id FROM theme_catalog_sources WHERE enabled = TRUE ...
      if (sql.startsWith('SELECT id FROM theme_catalog_sources WHERE enabled = TRUE')) {
        const rows = Array.from(sources.values())
          .filter((s) => s.enabled)
          .map((s) => ({ id: s.id }));
        return { rows };
      }

      // SELECT id, kind FROM theme_catalog_sources WHERE id = $1
      if (sql === 'SELECT id, kind FROM theme_catalog_sources WHERE id = $1') {
        const row = sources.get(params[0]);
        return { rows: row ? [{ id: row.id, kind: row.kind }] : [] };
      }

      // SELECT ... FROM theme_catalog_sources WHERE id = $1
      if (sql.includes('FROM theme_catalog_sources WHERE id = $1')) {
        const row = sources.get(params[0]);
        return { rows: row ? [{ ...row }] : [] };
      }

      // SELECT ... FROM theme_catalog_sources ORDER BY ...
      if (sql.includes('FROM theme_catalog_sources ORDER BY')) {
        const rows = Array.from(sources.values()).sort((a, b) => {
          const ka = a.kind === 'official' ? 0 : 1;
          const kb = b.kind === 'official' ? 0 : 1;
          if (ka !== kb) return ka - kb;
          return a.created_at.localeCompare(b.created_at);
        });
        return { rows: rows.map((r) => ({ ...r })) };
      }

      // SELECT source_id, COUNT(*)::int AS cnt FROM cached_catalog_themes GROUP BY source_id
      if (sql.includes('FROM cached_catalog_themes GROUP BY source_id')) {
        const counts = new Map();
        for (const t of cachedThemes.values()) {
          counts.set(t.source_id, (counts.get(t.source_id) ?? 0) + 1);
        }
        return {
          rows: Array.from(counts.entries()).map(([source_id, cnt]) => ({ source_id, cnt })),
        };
      }

      // SELECT COUNT(*)::int AS cnt FROM cached_catalog_themes WHERE source_id = $1
      if (sql.includes('COUNT(*)::int AS cnt FROM cached_catalog_themes WHERE source_id = $1')) {
        let cnt = 0;
        for (const t of cachedThemes.values()) {
          if (t.source_id === params[0]) cnt += 1;
        }
        return { rows: [{ cnt }] };
      }

      // SELECT theme_id, sha256, enabled FROM cached_catalog_themes WHERE source_id = $1
      if (sql.startsWith('SELECT theme_id, sha256, enabled FROM cached_catalog_themes WHERE source_id = $1')) {
        const rows = Array.from(cachedThemes.values())
          .filter((t) => t.source_id === params[0])
          .map((t) => ({ theme_id: t.theme_id, sha256: t.sha256, enabled: t.enabled }));
        return { rows };
      }

      // UPDATE theme_catalog_sources SET label = $2, url = $3 ...
      if (sql.startsWith('UPDATE theme_catalog_sources SET label = $2')) {
        const [id, label, url, enabled, ttl, resetEtag] = params;
        const row = sources.get(id);
        if (!row) return { rows: [] };
        row.label = label;
        row.url = url;
        row.enabled = enabled;
        row.cache_ttl_minutes = ttl;
        if (resetEtag) row.etag = null;
        return { rows: [{ ...row }] };
      }

      // UPDATE theme_catalog_sources SET last_fetched_at = $2, last_error = NULL, etag = $3
      if (sql.startsWith('UPDATE theme_catalog_sources SET last_fetched_at = $2')) {
        const [id, lastFetchedAt, etag] = params;
        const row = sources.get(id);
        if (!row) return { rows: [] };
        row.last_fetched_at = lastFetchedAt;
        row.last_error = null;
        row.etag = etag;
        return { rows: [{ ...row }] };
      }

      // UPDATE theme_catalog_sources SET etag = $2, last_fetched_at = $3, last_error = $4, cached_catalog_json = $5::jsonb
      if (sql.startsWith('UPDATE theme_catalog_sources SET etag = $2')) {
        const [id, etag, lastFetchedAt, lastError, cachedJson] = params;
        const row = sources.get(id);
        if (!row) return { rows: [] };
        row.etag = etag;
        row.last_fetched_at = lastFetchedAt;
        row.last_error = lastError;
        row.cached_catalog_json = JSON.parse(cachedJson);
        return { rows: [{ ...row }] };
      }

      // UPDATE theme_catalog_sources SET last_error = $2 WHERE id = $1
      if (sql.startsWith('UPDATE theme_catalog_sources SET last_error = $2')) {
        const [id, errText] = params;
        const row = sources.get(id);
        if (row) row.last_error = errText;
        return { rows: [] };
      }

      // INSERT INTO cached_catalog_themes ... ON CONFLICT DO UPDATE
      if (sql.startsWith('INSERT INTO cached_catalog_themes')) {
        const [sourceId, themeId, version, sha256, enabled, presetJson, syncedAt] = params;
        const key = `${sourceId}:${themeId}`;
        const existing = cachedThemes.get(key);
        cachedThemes.set(key, {
          source_id: sourceId,
          theme_id: themeId,
          version,
          sha256,
          enabled: existing ? existing.enabled : enabled,
          preset_json: JSON.parse(presetJson),
          synced_at: syncedAt,
        });
        return { rows: [] };
      }

      // UPDATE cached_catalog_themes SET enabled = $3 WHERE source_id = $1 AND theme_id = $2
      if (sql.startsWith('UPDATE cached_catalog_themes SET enabled = $3')) {
        const [sourceId, themeId, enabled] = params;
        const key = `${sourceId}:${themeId}`;
        const existing = cachedThemes.get(key);
        if (!existing) return { rows: [] };
        existing.enabled = enabled;
        return { rows: [{ theme_id: themeId }] };
      }

      // DELETE FROM cached_catalog_themes WHERE source_id = $1 AND theme_id = $2
      if (sql === 'DELETE FROM cached_catalog_themes WHERE source_id = $1 AND theme_id = $2') {
        cachedThemes.delete(`${params[0]}:${params[1]}`);
        return { rows: [] };
      }

      // DELETE FROM cached_catalog_themes WHERE source_id = $1
      if (sql === 'DELETE FROM cached_catalog_themes WHERE source_id = $1') {
        for (const [key, val] of cachedThemes.entries()) {
          if (val.source_id === params[0]) cachedThemes.delete(key);
        }
        return { rows: [] };
      }

      // DELETE FROM theme_catalog_sources WHERE id = $1
      if (sql === 'DELETE FROM theme_catalog_sources WHERE id = $1') {
        sources.delete(params[0]);
        return { rows: [] };
      }

      // JOIN cached_catalog_themes + theme_catalog_sources (both verwaltet and active presets)
      if (sql.includes('FROM cached_catalog_themes t INNER JOIN theme_catalog_sources s')) {
        const nurAktiveThemes = sql.includes('AND t.enabled = TRUE');
        const rows = [];
        for (const t of cachedThemes.values()) {
          const src = sources.get(t.source_id);
          if (!src || !src.enabled) continue;
          if (nurAktiveThemes && !t.enabled) continue;
          rows.push({
            ...t,
            source_label: src.label,
            _kindRank: src.kind === 'official' ? 0 : 1,
          });
        }
        rows.sort((a, b) => a._kindRank - b._kindRank || a.theme_id.localeCompare(b.theme_id));
        return { rows };
      }

      throw new Error(`Unbekanntes Mock-SQL: ${sql}`);
    },
  };
}

const SYSADMIN_CTX = (db) => ({
  db,
  user: { uuid: 'admin-1', benutzername: 'admin', istSysadmin: true },
  activeScope: { type: 'user' },
  space: null,
  spaceBreadcrumbs: [],
  effectiveRole: null,
  isReadOnly: false,
  lockInfo: null,
  userTags: [],
  memberSpaces: [],
});

const NORMAL_USER_CTX = (db) => ({
  db,
  user: { uuid: 'user-1', benutzername: 'member', istSysadmin: false },
  activeScope: { type: 'user' },
  space: null,
  spaceBreadcrumbs: [],
  effectiveRole: null,
  isReadOnly: false,
  lockInfo: null,
  userTags: [],
  memberSpaces: [],
});

const PUBLIC_DNS = async () => [{ address: '185.199.108.133', family: 4 }];

test('SSRF-Guard blockiert http://, localhost, private/Metadata-IPs, Credentials und private DNS-Auflösung', async () => {
  const db = erstelleMockDb();
  const plugin = erstelleThemePackBackendPlugin({
    dnsLookup: async (host) => {
      if (host === 'evil.example.org') return [{ address: '10.0.0.5', family: 4 }];
      if (host === 'metadata-rebind.example.org') return [{ address: '169.254.169.254', family: 4 }];
      return [{ address: '185.199.108.133', family: 4 }];
    },
    fetchFn: async () => new Response('should-not-run', { status: 200 }),
  });

  const blockierteUrls = [
    'http://example.org/catalog.json',
    'https://localhost/catalog.json',
    'https://127.0.0.1/catalog.json',
    'https://169.254.169.254/latest/meta-data/',
    'https://192.168.1.10/catalog.json',
    'https://[::1]/catalog.json',
    'https://user:pass@example.org/catalog.json',
    'https://internal.local/catalog.json',
    'https://metadata.google.internal/computeMetadata/v1/',
  ];

  for (const url of blockierteUrls) {
    const res = await plugin.handleRequest(
      {
        method: 'POST',
        path: '/catalog-sources',
        scope: 'system',
        body: { label: 'Unsicher', url },
      },
      SYSADMIN_CTX(db)
    );
    assert.equal(res.status, 400, `URL hätte blockiert werden müssen: ${url}`);
    assert.equal(res.body.code, 'UNSAFE_URL');
  }

  // DNS-Rebinding / private IP bei Sync blockieren
  const created = await plugin.handleRequest(
    {
      method: 'POST',
      path: '/catalog-sources',
      scope: 'system',
      body: { label: 'DNS Rebind', url: 'https://evil.example.org/catalog.json' },
    },
    SYSADMIN_CTX(db)
  );
  assert.equal(created.status, 201);

  const syncRes = await plugin.handleRequest(
    {
      method: 'POST',
      path: `/catalog-sources/${created.body.source.id}/sync`,
      scope: 'system',
    },
    SYSADMIN_CTX(db)
  );
  assert.equal(syncRes.status, 400);
  assert.equal(syncRes.body.code, 'UNSAFE_URL');
});

test('Nur System-Admins dürfen Katalog-Quellen lesen, anlegen oder synchronisieren', async () => {
  const db = erstelleMockDb();
  const plugin = erstelleThemePackBackendPlugin({ dnsLookup: PUBLIC_DNS });

  const listRes = await plugin.handleRequest(
    { method: 'GET', path: '/catalog-sources', scope: 'system' },
    NORMAL_USER_CTX(db)
  );
  assert.equal(listRes.status, 403);

  const syncRes = await plugin.handleRequest(
    { method: 'POST', path: '/catalog-sources/sync-all', scope: 'system' },
    NORMAL_USER_CTX(db)
  );
  assert.equal(syncRes.status, 403);
});

test('Vollständiger Katalog-Sync mit ETag/304, SHA-256-Prüfung, WCAG-Validierung, Toggle & Offline-Fallback', async () => {
  const db = erstelleMockDb();
  const nordicRaw = await fs.readFile(path.join(ROOT_DIR, 'catalog-repo/themes/nordic-frost.json'));
  const forestRaw = await fs.readFile(path.join(ROOT_DIR, 'catalog-repo/themes/forest-turf.json'));
  const nordicSha = crypto.createHash('sha256').update(nordicRaw).digest('hex');
  const forestSha = crypto.createHash('sha256').update(forestRaw).digest('hex');

  // Manipuliertes Theme mit falschem Hash + ungültiges Kontrast-Theme
  const badThemeObj = JSON.parse(nordicRaw.toString('utf8'));
  badThemeObj.id = 'broken-contrast';
  badThemeObj.tokens['--sl-text-heading'] = '#F1F5F9'; // Kontrast < 7.0 auf weißem Canvas
  const badThemeBuf = Buffer.from(JSON.stringify(badThemeObj), 'utf8');
  const badThemeSha = crypto.createHash('sha256').update(badThemeBuf).digest('hex');

  const catalogDoc = {
    schemaVersion: 1,
    generatedAt: '2026-12-11T00:00:00.000Z',
    themes: [
      {
        id: 'nordic-frost',
        name: 'Nordic Frost (Hell)',
        beschreibung: 'Kühles Eisblau.',
        colorScheme: 'light',
        version: '1.0.0',
        minThemeEngineVersion: 2,
        themePath: 'themes/nordic-frost.json',
        sha256: nordicSha,
      },
      {
        id: 'forest-turf',
        name: 'Forest Turf (Dunkel)',
        beschreibung: 'Tiefgrün.',
        colorScheme: 'dark',
        version: '1.0.0',
        minThemeEngineVersion: 2,
        themePath: 'themes/forest-turf.json',
        sha256: forestSha,
      },
      {
        id: 'tampered-hash',
        name: 'Tampered',
        beschreibung: 'Soll wegen Hash-Mismatch abgelehnt werden.',
        colorScheme: 'light',
        version: '1.0.0',
        minThemeEngineVersion: 2,
        themePath: 'themes/nordic-frost.json',
        sha256: 'f'.repeat(64),
      },
      {
        id: 'broken-contrast',
        name: 'Broken Contrast',
        beschreibung: 'Soll wegen WCAG abgelehnt werden.',
        colorScheme: 'light',
        version: '1.0.0',
        minThemeEngineVersion: 2,
        themePath: 'themes/broken-contrast.json',
        sha256: badThemeSha,
      },
    ],
  };

  let catalogCalls = 0;
  const mockFetch = async (url, init) => {
    const u = String(url);
    const ifNoneMatch = init?.headers?.['If-None-Match'];
    if (u.endsWith('/catalog.json')) {
      catalogCalls += 1;
      if (ifNoneMatch === '"etag-v1"') {
        return new Response(null, { status: 304, headers: { etag: '"etag-v1"' } });
      }
      return new Response(JSON.stringify(catalogDoc), {
        status: 200,
        headers: { 'content-type': 'application/json', etag: '"etag-v1"' },
      });
    }
    if (u.endsWith('/themes/nordic-frost.json')) {
      return new Response(nordicRaw, { status: 200 });
    }
    if (u.endsWith('/themes/forest-turf.json')) {
      return new Response(forestRaw, { status: 200 });
    }
    if (u.endsWith('/themes/broken-contrast.json')) {
      return new Response(badThemeBuf, { status: 200 });
    }
    return new Response('Not Found', { status: 404 });
  };

  const plugin = erstelleThemePackBackendPlugin({
    dnsLookup: PUBLIC_DNS,
    fetchFn: mockFetch,
    now: () => new Date('2026-12-11T12:00:00.000Z'),
  });

  // 1. Standard-Quelle existiert automatisch und lässt sich nicht löschen
  const listRes = await plugin.handleRequest(
    { method: 'GET', path: '/catalog-sources', scope: 'system' },
    SYSADMIN_CTX(db)
  );
  assert.equal(listRes.status, 200);
  assert.equal(listRes.body.sources.length, 1);
  assert.equal(listRes.body.sources[0].id, 'official');

  const delOfficial = await plugin.handleRequest(
    { method: 'DELETE', path: '/catalog-sources/official', scope: 'system' },
    SYSADMIN_CTX(db)
  );
  assert.equal(delOfficial.status, 400);
  assert.equal(delOfficial.body.code, 'CANNOT_DELETE_OFFICIAL');

  // 2. Initialer Sync: 2 gültige Themes geladen, 2 ungültige (Hash + WCAG) abgelehnt
  const sync1 = await plugin.handleRequest(
    { method: 'POST', path: '/catalog-sources/official/sync', scope: 'system' },
    SYSADMIN_CTX(db)
  );
  assert.equal(sync1.status, 200);
  assert.equal(sync1.body.notModified, false);
  assert.equal(sync1.body.downloadedCount, 2);
  assert.equal(sync1.body.warnings.length, 2);
  assert.match(sync1.body.warnings[0], /SHA-256-Mismatch/);
  assert.match(sync1.body.warnings[1], /Kontrast/);

  // 3. Zweiter Sync sendet ETag und erhält HTTP 304
  const sync2 = await plugin.handleRequest(
    { method: 'POST', path: '/catalog-sources/official/sync', scope: 'system' },
    SYSADMIN_CTX(db)
  );
  assert.equal(sync2.status, 200);
  assert.equal(sync2.body.notModified, true);
  assert.equal(sync2.body.downloadedCount, 0);
  assert.equal(catalogCalls, 2);

  // 4. listThemePresets liefert 9 eingebettete + 2 aktive Katalog-Themes = 11
  const aktivePresets = await plugin.listThemePresets({ db });
  assert.equal(aktivePresets.length, 11);
  assert.ok(aktivePresets.some((p) => p.id === 'nordic-frost'));
  assert.ok(aktivePresets.some((p) => p.id === 'forest-turf'));

  // 5. Einzelnes Katalog-Theme ausblenden reduziert aktive Presets auf 10
  const toggleRes = await plugin.handleRequest(
    {
      method: 'PATCH',
      path: '/themes/official/forest-turf',
      scope: 'system',
      body: { enabled: false },
    },
    SYSADMIN_CTX(db)
  );
  assert.equal(toggleRes.status, 200);

  const nachToggle = await plugin.handlePublicRequest(
    { method: 'GET', path: '/themes', scope: 'system' },
    db
  );
  assert.equal(nachToggle.status, 200);
  assert.equal(nachToggle.body.themes.length, 10);
  assert.equal(nachToggle.body.themes.some((p) => p.id === 'forest-turf'), false);

  // 6. Offline-/DB-Fallback: Auch wenn DB fehlschlägt, bleiben alle 9 eingebetteten Themes verfügbar
  const kaputteDb = {
    schema: 'plugin_themepack',
    async query() {
      throw new Error('DB offline');
    },
  };
  const fallbackPresets = await plugin.listThemePresets({ db: kaputteDb });
  assert.equal(fallbackPresets.length, 9);
});
