import crypto from 'node:crypto';
import type { PluginDbScope, PluginThemePreset } from '@sidelineos/plugin-sdk';
import manifest from '../../plugin.json';
import {
  MAX_KATALOG_BYTES,
  MAX_THEME_JSON_BYTES,
  loeseKatalogAssetUrlAuf,
  validiereThemeKatalogDokument,
  type ThemeKatalogDokument,
} from '../shared/themeCatalogContract.ts';
import { validiereThemePresetV2 } from '../shared/themeValidator.ts';
import { pruefeSichereHttpsUrl, sichererHttpsAbruf, type DnsLookupFn } from './urlGuard.ts';

export const STANDARD_KATALOG_QUELLE_ID = 'official';
export const STANDARD_KATALOG_LABEL = 'Offizieller SidelineOS Theme-Katalog';
export const STANDARD_KATALOG_URL =
  'https://raw.githubusercontent.com/moritztw/SidelineOS-theme-catalog/main/catalog-repo/catalog.json';
const LEGACY_STANDARD_KATALOG_URL =
  'https://raw.githubusercontent.com/moritztw/SidelineOS-theme-catalog/main/catalog.json';
export const STANDARD_CACHE_TTL_MINUTEN = 60;
export const MIN_CACHE_TTL_MINUTEN = 5;
export const MAX_CACHE_TTL_MINUTEN = 1440;

export class ThemePackBackendFehler extends Error {
  readonly status: number;
  readonly code: string;

  constructor(nachricht: string, status = 400, code = 'BAD_REQUEST') {
    super(nachricht);
    this.name = 'ThemePackBackendFehler';
    this.status = status;
    this.code = code;
  }
}

export interface ThemePackServerDeps {
  fetchFn?: typeof fetch;
  dnsLookup?: DnsLookupFn;
  now?: () => Date;
  defaultCatalogUrl?: string;
}

export interface ThemeKatalogQuelleDto {
  id: string;
  label: string;
  url: string;
  kind: 'official' | 'custom';
  enabled: boolean;
  cacheTtlMinutes: number;
  etag: string | null;
  lastFetchedAt: string | null;
  lastError: string | null;
  themeCount: number;
  syncedThemeCount: number;
  createdAt: string;
}

export interface VerwaltetesThemeDto {
  id: string;
  sourceId: string;
  sourceLabel: string;
  origin: 'bundled' | 'catalog';
  version: string;
  enabled: boolean;
  sha256: string | null;
  syncedAt: string | null;
  preset: PluginThemePreset;
}

interface QuelleDbZeile {
  id: string;
  label: string;
  url: string;
  kind: string;
  enabled: boolean;
  cache_ttl_minutes: number;
  etag: string | null;
  last_fetched_at: string | Date | null;
  last_error: string | null;
  cached_catalog_json: unknown;
  created_at: string | Date;
}

interface GecachtesThemeDbZeile {
  source_id: string;
  source_label?: string;
  theme_id: string;
  version: string;
  sha256: string;
  enabled: boolean;
  preset_json: unknown;
  synced_at: string | Date;
}

function formatIso(wert: string | Date | null | undefined): string | null {
  if (!wert) return null;
  return wert instanceof Date ? wert.toISOString() : String(wert);
}

function parseJsonObjekt<T>(raw: unknown): T | null {
  if (!raw) return null;
  try {
    return (typeof raw === 'string' ? JSON.parse(raw) : raw) as T;
  } catch {
    return null;
  }
}

function parseGecachterKatalog(raw: unknown): ThemeKatalogDokument | null {
  const obj = parseJsonObjekt<unknown>(raw);
  if (!obj) return null;
  try {
    return validiereThemeKatalogDokument(obj);
  } catch {
    return null;
  }
}

function bereinigeTtlMinuten(wert: unknown, fallback = STANDARD_CACHE_TTL_MINUTEN): number {
  if (wert === undefined || wert === null || wert === '') return fallback;
  const num = Number(wert);
  if (!Number.isInteger(num) || num < MIN_CACHE_TTL_MINUTEN || num > MAX_CACHE_TTL_MINUTEN) {
    throw new ThemePackBackendFehler(
      `cacheTtlMinutes muss zwischen ${MIN_CACHE_TTL_MINUTEN} und ${MAX_CACHE_TTL_MINUTEN} liegen.`,
      400,
      'INVALID_TTL'
    );
  }
  return num;
}

export function holeEingebetteteCoreThemes(): PluginThemePreset[] {
  return ((manifest.themes ?? []) as PluginThemePreset[]).map((p) => ({ ...p }));
}

export async function stelleStandardQuelleSicher(
  db: PluginDbScope,
  deps: ThemePackServerDeps = {}
): Promise<void> {
  const url = deps.defaultCatalogUrl ?? STANDARD_KATALOG_URL;
  await db.query(
    `INSERT INTO theme_catalog_sources (id, label, url, kind, enabled, cache_ttl_minutes)
     VALUES ($1, $2, $3, 'official', TRUE, $4)
     ON CONFLICT (id) DO UPDATE
       SET url = EXCLUDED.url,
           etag = NULL
       WHERE theme_catalog_sources.url = $5`,
    [
      STANDARD_KATALOG_QUELLE_ID,
      STANDARD_KATALOG_LABEL,
      url,
      STANDARD_CACHE_TTL_MINUTEN,
      LEGACY_STANDARD_KATALOG_URL,
    ]
  );
}

function mappeQuelle(zeile: QuelleDbZeile, syncedCount: number): ThemeKatalogQuelleDto {
  const katalog = parseGecachterKatalog(zeile.cached_catalog_json);
  return {
    id: zeile.id,
    label: zeile.label,
    url: zeile.url,
    kind: zeile.kind === 'official' ? 'official' : 'custom',
    enabled: Boolean(zeile.enabled),
    cacheTtlMinutes: Number(zeile.cache_ttl_minutes) || STANDARD_CACHE_TTL_MINUTEN,
    etag: zeile.etag ?? null,
    lastFetchedAt: formatIso(zeile.last_fetched_at),
    lastError: zeile.last_error ?? null,
    themeCount: katalog?.themes.length ?? 0,
    syncedThemeCount: syncedCount,
    createdAt: formatIso(zeile.created_at) ?? new Date(0).toISOString(),
  };
}

export async function listeKatalogQuellen(
  db: PluginDbScope,
  deps: ThemePackServerDeps = {}
): Promise<ThemeKatalogQuelleDto[]> {
  await stelleStandardQuelleSicher(db, deps);
  const [quellenRes, countsRes] = await Promise.all([
    db.query<QuelleDbZeile>(
      `SELECT id, label, url, kind, enabled, cache_ttl_minutes, etag, last_fetched_at,
              last_error, cached_catalog_json, created_at
       FROM theme_catalog_sources
       ORDER BY CASE WHEN kind = 'official' THEN 0 ELSE 1 END, created_at ASC`
    ),
    db.query<{ source_id: string; cnt: string | number }>(
      `SELECT source_id, COUNT(*)::int AS cnt FROM cached_catalog_themes GROUP BY source_id`
    ),
  ]);

  const countMap = new Map<string, number>();
  for (const row of countsRes.rows) {
    countMap.set(row.source_id, Number(row.cnt) || 0);
  }

  return quellenRes.rows.map((z) => mappeQuelle(z, countMap.get(z.id) ?? 0));
}

export async function erstelleKatalogQuelle(
  db: PluginDbScope,
  input: { label?: unknown; url?: unknown; cacheTtlMinutes?: unknown; enabled?: unknown },
  deps: ThemePackServerDeps = {}
): Promise<ThemeKatalogQuelleDto> {
  await stelleStandardQuelleSicher(db, deps);
  const label = typeof input.label === 'string' ? input.label.trim() : '';
  if (!label || label.length > 100) {
    throw new ThemePackBackendFehler(
      'Bitte einen gültigen Namen für die Katalog-Quelle angeben (1–100 Zeichen).',
      400,
      'INVALID_LABEL'
    );
  }

  const rawUrl = typeof input.url === 'string' ? input.url.trim() : '';
  const sichereUrl = pruefeSichereHttpsUrl(rawUrl).toString();
  const ttl = bereinigeTtlMinuten(input.cacheTtlMinutes);
  const enabled = input.enabled === undefined ? true : Boolean(input.enabled);
  const id = `src-${crypto.randomUUID()}`;

  const vorhanden = await db.query<{ id: string }>(
    `SELECT id FROM theme_catalog_sources WHERE url = $1`,
    [sichereUrl]
  );
  if (vorhanden.rows.length > 0) {
    throw new ThemePackBackendFehler(
      'Diese Katalog-URL ist bereits registriert.',
      409,
      'DUPLICATE_SOURCE_URL'
    );
  }

  const inserted = await db.query<QuelleDbZeile>(
    `INSERT INTO theme_catalog_sources (id, label, url, kind, enabled, cache_ttl_minutes)
     VALUES ($1, $2, $3, 'custom', $4, $5)
     RETURNING id, label, url, kind, enabled, cache_ttl_minutes, etag, last_fetched_at,
               last_error, cached_catalog_json, created_at`,
    [id, label, sichereUrl, enabled, ttl]
  );
  return mappeQuelle(inserted.rows[0], 0);
}

export async function aktualisiereKatalogQuelle(
  db: PluginDbScope,
  sourceId: string,
  patch: { label?: unknown; url?: unknown; enabled?: unknown; cacheTtlMinutes?: unknown },
  deps: ThemePackServerDeps = {}
): Promise<ThemeKatalogQuelleDto> {
  await stelleStandardQuelleSicher(db, deps);
  const res = await db.query<QuelleDbZeile>(
    `SELECT id, label, url, kind, enabled, cache_ttl_minutes, etag, last_fetched_at,
            last_error, cached_catalog_json, created_at
     FROM theme_catalog_sources WHERE id = $1`,
    [sourceId]
  );
  const aktuell = res.rows[0];
  if (!aktuell) {
    throw new ThemePackBackendFehler('Katalog-Quelle nicht gefunden.', 404, 'SOURCE_NOT_FOUND');
  }

  let neuesLabel = aktuell.label;
  if (patch.label !== undefined) {
    const trimmed = typeof patch.label === 'string' ? patch.label.trim() : '';
    if (!trimmed || trimmed.length > 100) {
      throw new ThemePackBackendFehler('Ungültiger Name für die Katalog-Quelle.', 400, 'INVALID_LABEL');
    }
    neuesLabel = trimmed;
  }

  let neueUrl = aktuell.url;
  let etagZuruecksetzen = false;
  if (patch.url !== undefined) {
    if (aktuell.kind === 'official') {
      throw new ThemePackBackendFehler(
        'Die URL des offiziellen SidelineOS Theme-Katalogs kann nicht geändert werden.',
        400,
        'OFFICIAL_URL_IMMUTABLE'
      );
    }
    const rawUrl = typeof patch.url === 'string' ? patch.url.trim() : '';
    neueUrl = pruefeSichereHttpsUrl(rawUrl).toString();
    if (neueUrl !== aktuell.url) {
      etagZuruecksetzen = true;
    }
  }

  const neuesEnabled = patch.enabled === undefined ? aktuell.enabled : Boolean(patch.enabled);
  const neuesTtl =
    patch.cacheTtlMinutes === undefined
      ? Number(aktuell.cache_ttl_minutes) || STANDARD_CACHE_TTL_MINUTEN
      : bereinigeTtlMinuten(patch.cacheTtlMinutes);

  const updated = await db.query<QuelleDbZeile>(
    `UPDATE theme_catalog_sources
     SET label = $2,
         url = $3,
         enabled = $4,
         cache_ttl_minutes = $5,
         etag = CASE WHEN $6 THEN NULL ELSE etag END
     WHERE id = $1
     RETURNING id, label, url, kind, enabled, cache_ttl_minutes, etag, last_fetched_at,
               last_error, cached_catalog_json, created_at`,
    [sourceId, neuesLabel, neueUrl, neuesEnabled, neuesTtl, etagZuruecksetzen]
  );

  const cntRes = await db.query<{ cnt: string | number }>(
    `SELECT COUNT(*)::int AS cnt FROM cached_catalog_themes WHERE source_id = $1`,
    [sourceId]
  );

  return mappeQuelle(updated.rows[0], Number(cntRes.rows[0]?.cnt) || 0);
}

export async function loescheKatalogQuelle(
  db: PluginDbScope,
  sourceId: string,
  deps: ThemePackServerDeps = {}
): Promise<void> {
  await stelleStandardQuelleSicher(db, deps);
  const res = await db.query<{ id: string; kind: string }>(
    `SELECT id, kind FROM theme_catalog_sources WHERE id = $1`,
    [sourceId]
  );
  const quelle = res.rows[0];
  if (!quelle) {
    throw new ThemePackBackendFehler('Katalog-Quelle nicht gefunden.', 404, 'SOURCE_NOT_FOUND');
  }
  if (quelle.kind === 'official') {
    throw new ThemePackBackendFehler(
      'Der offizielle Theme-Katalog kann nur deaktiviert, aber nicht gelöscht werden.',
      400,
      'CANNOT_DELETE_OFFICIAL'
    );
  }
  await db.query(`DELETE FROM cached_catalog_themes WHERE source_id = $1`, [sourceId]);
  await db.query(`DELETE FROM theme_catalog_sources WHERE id = $1`, [sourceId]);
}

export interface SyncErgebnisDto {
  source: ThemeKatalogQuelleDto;
  notModified: boolean;
  downloadedCount: number;
  skippedCount: number;
  removedCount: number;
  warnings: string[];
}

/**
 * Synchronisiert eine Katalog-Quelle via HTTPS (`ETag` / HTTP `304`),
 * lädt neue/geänderte Theme-JSONs, prüft SHA-256, validiert alle 38 `--sl-*`-Tokens,
 * erlaubte Core-Fonts sowie WCAG-Kontraste und speichert sie im Plugin-Schema.
 */
export async function synchronisiereKatalogQuelle(
  db: PluginDbScope,
  sourceId: string,
  deps: ThemePackServerDeps = {}
): Promise<SyncErgebnisDto> {
  await stelleStandardQuelleSicher(db, deps);
  const now = (deps.now ?? (() => new Date()))();
  const res = await db.query<QuelleDbZeile>(
    `SELECT id, label, url, kind, enabled, cache_ttl_minutes, etag, last_fetched_at,
            last_error, cached_catalog_json, created_at
     FROM theme_catalog_sources WHERE id = $1`,
    [sourceId]
  );
  const quelle = res.rows[0];
  if (!quelle) {
    throw new ThemePackBackendFehler('Katalog-Quelle nicht gefunden.', 404, 'SOURCE_NOT_FOUND');
  }

  try {
    const antwort = await sichererHttpsAbruf(quelle.url, {
      etag: quelle.etag,
      maxBytes: MAX_KATALOG_BYTES,
      fetchFn: deps.fetchFn,
      dnsLookup: deps.dnsLookup,
    });

    if (antwort.notModified) {
      const updated = await db.query<QuelleDbZeile>(
        `UPDATE theme_catalog_sources
         SET last_fetched_at = $2, last_error = NULL, etag = $3
         WHERE id = $1
         RETURNING id, label, url, kind, enabled, cache_ttl_minutes, etag, last_fetched_at,
                   last_error, cached_catalog_json, created_at`,
        [sourceId, now.toISOString(), antwort.etag]
      );
      const cntRes = await db.query<{ cnt: string | number }>(
        `SELECT COUNT(*)::int AS cnt FROM cached_catalog_themes WHERE source_id = $1`,
        [sourceId]
      );
      return {
        source: mappeQuelle(updated.rows[0], Number(cntRes.rows[0]?.cnt) || 0),
        notModified: true,
        downloadedCount: 0,
        skippedCount: Number(cntRes.rows[0]?.cnt) || 0,
        removedCount: 0,
        warnings: [],
      };
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(antwort.buffer.toString('utf8'));
    } catch {
      throw new ThemePackBackendFehler(
        'Katalog-Antwort enthält ungültiges JSON.',
        422,
        'INVALID_CATALOG_JSON'
      );
    }

    const katalog = validiereThemeKatalogDokument(parsed);

    const bestehendRes = await db.query<{
      theme_id: string;
      sha256: string;
      enabled: boolean;
    }>(`SELECT theme_id, sha256, enabled FROM cached_catalog_themes WHERE source_id = $1`, [
      sourceId,
    ]);
    const bestehendMap = new Map<string, { sha256: string; enabled: boolean }>();
    for (const row of bestehendRes.rows) {
      bestehendMap.set(row.theme_id, { sha256: row.sha256, enabled: Boolean(row.enabled) });
    }

    let downloadedCount = 0;
    let skippedCount = 0;
    const warnings: string[] = [];
    const gueltigeIds = new Set<string>();

    for (const eintrag of katalog.themes) {
      const bereitsDa = bestehendMap.get(eintrag.id);
      if (bereitsDa && bereitsDa.sha256 === eintrag.sha256) {
        gueltigeIds.add(eintrag.id);
        skippedCount += 1;
        continue;
      }

      try {
        const assetUrl = loeseKatalogAssetUrlAuf(quelle.url, eintrag.themePath);
        const themeAntwort = await sichererHttpsAbruf(assetUrl, {
          maxBytes: MAX_THEME_JSON_BYTES,
          fetchFn: deps.fetchFn,
          dnsLookup: deps.dnsLookup,
        });

        const berechneterHash = crypto
          .createHash('sha256')
          .update(themeAntwort.buffer)
          .digest('hex');
        if (berechneterHash !== eintrag.sha256) {
          throw new Error(
            `SHA-256-Mismatch für "${eintrag.id}" (erwartet ${eintrag.sha256.slice(0, 12)}…, erhalten ${berechneterHash.slice(0, 12)}…).`
          );
        }

        let rawTheme: unknown;
        try {
          rawTheme = JSON.parse(themeAntwort.buffer.toString('utf8'));
        } catch {
          throw new Error(`Theme "${eintrag.id}" enthält ungültiges JSON.`);
        }

        const validiertesPreset = validiereThemePresetV2(rawTheme);
        if (validiertesPreset.id !== eintrag.id) {
          throw new Error(
            `Theme-ID "${validiertesPreset.id}" weicht vom Katalog-Eintrag "${eintrag.id}" ab.`
          );
        }

        await db.query(
          `INSERT INTO cached_catalog_themes
             (source_id, theme_id, version, sha256, enabled, preset_json, synced_at)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
           ON CONFLICT (source_id, theme_id) DO UPDATE SET
             version = EXCLUDED.version,
             sha256 = EXCLUDED.sha256,
             preset_json = EXCLUDED.preset_json,
             synced_at = EXCLUDED.synced_at`,
          [
            sourceId,
            eintrag.id,
            eintrag.version,
            eintrag.sha256,
            bereitsDa ? bereitsDa.enabled : true,
            JSON.stringify(validiertesPreset),
            now.toISOString(),
          ]
        );
        gueltigeIds.add(eintrag.id);
        downloadedCount += 1;
      } catch (themeErr) {
        warnings.push(
          `${eintrag.id}: ${themeErr instanceof Error ? themeErr.message : String(themeErr)}`
        );
      }
    }

    let removedCount = 0;
    for (const alteId of bestehendMap.keys()) {
      if (!gueltigeIds.has(alteId)) {
        await db.query(
          `DELETE FROM cached_catalog_themes WHERE source_id = $1 AND theme_id = $2`,
          [sourceId, alteId]
        );
        removedCount += 1;
      }
    }

    const fehlerHinweis = warnings.length > 0 ? warnings.join(' | ') : null;
    const updated = await db.query<QuelleDbZeile>(
      `UPDATE theme_catalog_sources
       SET etag = $2,
           last_fetched_at = $3,
           last_error = $4,
           cached_catalog_json = $5::jsonb
       WHERE id = $1
       RETURNING id, label, url, kind, enabled, cache_ttl_minutes, etag, last_fetched_at,
                 last_error, cached_catalog_json, created_at`,
      [sourceId, antwort.etag, now.toISOString(), fehlerHinweis, JSON.stringify(katalog)]
    );

    return {
      source: mappeQuelle(updated.rows[0], gueltigeIds.size),
      notModified: false,
      downloadedCount,
      skippedCount,
      removedCount,
      warnings,
    };
  } catch (err) {
    const fehlerText = err instanceof Error ? err.message : 'Unbekannter Sync-Fehler';
    await db.query(`UPDATE theme_catalog_sources SET last_error = $2 WHERE id = $1`, [
      sourceId,
      fehlerText,
    ]);
    throw err;
  }
}

export async function synchronisiereAlleAktivenQuellen(
  db: PluginDbScope,
  deps: ThemePackServerDeps = {}
): Promise<{
  results: Array<{
    sourceId: string;
    ok: boolean;
    notModified?: boolean;
    downloadedCount?: number;
    warnings?: string[];
    error?: string;
  }>;
}> {
  await stelleStandardQuelleSicher(db, deps);
  const quellen = await db.query<{ id: string }>(
    `SELECT id FROM theme_catalog_sources WHERE enabled = TRUE ORDER BY created_at ASC`
  );
  const results: Array<{
    sourceId: string;
    ok: boolean;
    notModified?: boolean;
    downloadedCount?: number;
    warnings?: string[];
    error?: string;
  }> = [];

  for (const q of quellen.rows) {
    try {
      const r = await synchronisiereKatalogQuelle(db, q.id, deps);
      results.push({
        sourceId: q.id,
        ok: true,
        notModified: r.notModified,
        downloadedCount: r.downloadedCount,
        warnings: r.warnings,
      });
    } catch (err) {
      results.push({
        sourceId: q.id,
        ok: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return { results };
}

export async function setzeKatalogThemeAktiv(
  db: PluginDbScope,
  sourceId: string,
  themeId: string,
  enabled: boolean
): Promise<boolean> {
  const res = await db.query<{ theme_id: string }>(
    `UPDATE cached_catalog_themes
     SET enabled = $3
     WHERE source_id = $1 AND theme_id = $2
     RETURNING theme_id`,
    [sourceId, themeId, enabled]
  );
  return res.rows.length > 0;
}

/**
 * Liefert alle verwalteten Themes (9 eingebettete Offline-Fallback-Themes + alle gecachten
 * Katalog-Themes aus aktiven Quellen) inklusive Metadaten für das Sysadmin-Panel.
 */
export async function listeVerwalteteThemes(
  db: PluginDbScope,
  deps: ThemePackServerDeps = {}
): Promise<VerwaltetesThemeDto[]> {
  await stelleStandardQuelleSicher(db, deps);
  const eingebettet = holeEingebetteteCoreThemes();
  const ergebnis: VerwaltetesThemeDto[] = eingebettet.map((preset) => ({
    id: preset.id,
    sourceId: 'bundled',
    sourceLabel: 'Eingebetteter Core-Grundstamm (Offline)',
    origin: 'bundled',
    version: manifest.version,
    enabled: true,
    sha256: null,
    syncedAt: null,
    preset,
  }));

  const res = await db.query<GecachtesThemeDbZeile>(
    `SELECT t.source_id, s.label AS source_label, t.theme_id, t.version, t.sha256,
            t.enabled, t.preset_json, t.synced_at
     FROM cached_catalog_themes t
     INNER JOIN theme_catalog_sources s ON s.id = t.source_id
     WHERE s.enabled = TRUE
     ORDER BY CASE WHEN s.kind = 'official' THEN 0 ELSE 1 END, t.theme_id ASC`
  );

  for (const row of res.rows) {
    const presetObj = parseJsonObjekt<PluginThemePreset>(row.preset_json);
    if (!presetObj) continue;
    ergebnis.push({
      id: row.theme_id,
      sourceId: row.source_id,
      sourceLabel: row.source_label ?? row.source_id,
      origin: 'catalog',
      version: row.version,
      enabled: Boolean(row.enabled),
      sha256: row.sha256,
      syncedAt: formatIso(row.synced_at),
      preset: presetObj,
    });
  }

  return ergebnis;
}

/**
 * Liefert die deduplizierte Liste aller aktiven `PluginThemePreset`-Objekte
 * (eingebetteter Grundstamm + aktivierte externe Katalog-Themes) für den Core-`theme:presets`-Adapter.
 */
export async function listeAktiveThemePresets(
  db: PluginDbScope,
  deps: ThemePackServerDeps = {}
): Promise<PluginThemePreset[]> {
  const eingebettet = holeEingebetteteCoreThemes();
  const byId = new Map<string, PluginThemePreset>();

  for (const preset of eingebettet) {
    byId.set(preset.id, preset);
  }

  try {
    await stelleStandardQuelleSicher(db, deps);
    const res = await db.query<GecachtesThemeDbZeile>(
      `SELECT t.theme_id, t.preset_json
       FROM cached_catalog_themes t
       INNER JOIN theme_catalog_sources s ON s.id = t.source_id
       WHERE s.enabled = TRUE AND t.enabled = TRUE
       ORDER BY CASE WHEN s.kind = 'official' THEN 0 ELSE 1 END, t.theme_id ASC`
    );

    for (const row of res.rows) {
      if (byId.has(row.theme_id)) continue; // Eingebettete Core-Themes bleiben geschützt
      const raw = parseJsonObjekt<unknown>(row.preset_json);
      if (!raw) continue;
      try {
        const valid = validiereThemePresetV2(raw);
        byId.set(valid.id, valid);
      } catch {
        // Ungültige Alt-Einträge still überspringen
      }
    }
  } catch {
    // Offline-/DB-Fallback: Die 9 eingebetteten Themes bleiben immer verfügbar
  }

  return Array.from(byId.values());
}
