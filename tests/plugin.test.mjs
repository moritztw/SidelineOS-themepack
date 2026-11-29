import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import zlib from 'node:zlib';
import { ladeThemeDateien } from '../scripts/sync-themes.mjs';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');

const GUELTIGE_PERMISSIONS_V2 = new Set([
  'db:plugin-schema',
  'storage:team-rw',
  'storage:club-rw',
  'notifications:send',
  'notifications:channel',
  'share:public-links',
  'theme:presets',
  'ui:account-panel',
  'ui:club-panel',
  'ui:system-panel',
  'storage:provider',
  'core:org-manage',
  'core:users-manage',
  'core:plugins-manage',
  'core:storage-quota-manage',
  'core:storage-nodes-manage',
  'dev:git-install',
]);

const GUELTIGE_ICONS_V2 = new Set([
  'film',
  'book-open',
  'clipboard-check',
  'layers',
  'puzzle',
  'users',
  'hard-drive',
  'mail',
  'store',
  'git-branch',
  'shield',
]);

const ALLE_ERFORDERLICHEN_TOKENS = [
  '--sl-color-scheme',
  '--sl-bg-canvas',
  '--sl-bg-topbar',
  '--sl-bg-surface',
  '--sl-bg-elevated',
  '--sl-border',
  '--sl-border-strong',
  '--sl-text-heading',
  '--sl-text-primary',
  '--sl-text-muted',
  '--sl-text-subtle',
  '--sl-accent',
  '--sl-accent-hover',
  '--sl-accent-contrast',
  '--sl-danger',
  '--sl-danger-text',
  '--sl-success',
  '--sl-success-text',
  '--sl-warning-text',
];

const ERLAUBTE_THEME_TOKENS = new Set(ALLE_ERFORDERLICHEN_TOKENS);
const THEME_SLUG_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/;
const HEX_REGEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

function relativeLuminanz(hex) {
  const clean = hex.replace('#', '');
  const expanded =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.slice(0, 6);
  const kanal = (idx) => {
    const v = Number.parseInt(expanded.slice(idx, idx + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * kanal(0) + 0.7152 * kanal(2) + 0.0722 * kanal(4);
}

function kontrast(hexA, hexB) {
  const l1 = relativeLuminanz(hexA);
  const l2 = relativeLuminanz(hexB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

test('plugin.json erfüllt alle SDK-v2.0-Validierungsregeln von SidelineOS-Core v0.2.0', async () => {
  const raw = await fs.readFile(path.join(ROOT_DIR, 'plugin.json'), 'utf8');
  const manifest = JSON.parse(raw);

  assert.equal(manifest.id, 'themepack');
  assert.match(manifest.id, /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/);
  assert.ok(manifest.name.trim().length > 0);
  assert.equal(manifest.version, '0.2.0');
  assert.equal(manifest.sdkVersion, '2.0');
  assert.equal(manifest.minCoreVersion, '0.2.0');
  assert.equal(manifest.author, 'moritztw');
  assert.equal(manifest.repositoryUrl, 'https://github.com/moritztw/SidelineOS-themepack');
  assert.ok(GUELTIGE_ICONS_V2.has(manifest.icon));

  assert.deepEqual(manifest.permissions, ['theme:presets']);
  for (const perm of manifest.permissions) {
    assert.ok(GUELTIGE_PERMISSIONS_V2.has(perm), `Unbekannte SDK-v2-Permission: ${perm}`);
  }

  assert.deepEqual(manifest.navigation, {
    surface: 'headless',
    scopes: ['global'],
  });

  // Veraltete SDK-v1.0-Felder dürfen nicht mehr vorhanden sein
  for (const altFeld of ['autor', 'status', 'standardAktiviert', 'hideHubTile', 'dbPrefix', 'settingsAnker']) {
    assert.equal(Object.hasOwn(manifest, altFeld), false, `Veraltetes v1-Feld gefunden: ${altFeld}`);
  }
});

test('Einzeldateien in themes/*.json sind vollständig, WCAG-konform und synchron zu plugin.json', async () => {
  const dateiPresets = await ladeThemeDateien(path.join(ROOT_DIR, 'themes'));
  const manifest = JSON.parse(await fs.readFile(path.join(ROOT_DIR, 'plugin.json'), 'utf8'));

  assert.ok(Array.isArray(manifest.themes), 'manifest.themes muss ein Array sein');
  assert.deepEqual(
    manifest.themes,
    dateiPresets,
    'plugin.json ist nicht synchron zu themes/*.json — bitte `npm run sync:themes` ausführen'
  );
  assert.ok(dateiPresets.length >= 4, 'ThemePack braucht mindestens 4 Presets');
  assert.ok(dateiPresets.length <= 20, 'Maximal 20 Presets pro Plugin erlaubt');

  const geseheneIds = new Set();
  for (const preset of dateiPresets) {
    assert.match(preset.id, THEME_SLUG_REGEX, `Ungültige Theme-ID: ${preset.id}`);
    assert.equal(geseheneIds.has(preset.id), false, `Doppelte Theme-ID: ${preset.id}`);
    geseheneIds.add(preset.id);

    assert.ok(typeof preset.name === 'string' && preset.name.trim().length > 0);
    assert.ok(preset.colorScheme === 'dark' || preset.colorScheme === 'light');
    assert.equal(typeof preset.tokens, 'object');

    for (const token of ALLE_ERFORDERLICHEN_TOKENS) {
      assert.ok(
        Object.hasOwn(preset.tokens, token),
        `Preset "${preset.id}" fehlt Token "${token}"`
      );
    }

    for (const [token, wert] of Object.entries(preset.tokens)) {
      assert.ok(ERLAUBTE_THEME_TOKENS.has(token), `Unbekannter CSS-Token: ${token}`);
      if (token === '--sl-color-scheme') {
        assert.equal(wert, preset.colorScheme, `--sl-color-scheme muss colorScheme entsprechen (${preset.id})`);
      } else {
        assert.match(String(wert), HEX_REGEX, `Ungültiger Hex-Wert für ${token}: ${wert}`);
      }
    }

    const t = preset.tokens;
    const flaechen = [t['--sl-bg-canvas'], t['--sl-bg-surface'], t['--sl-bg-topbar'], t['--sl-bg-elevated']];
    for (const bg of flaechen) {
      assert.ok(kontrast(t['--sl-text-heading'], bg) >= 7.0, `${preset.id}: Heading-Kontrast auf ${bg} < 7.0:1`);
      assert.ok(kontrast(t['--sl-text-primary'], bg) >= 7.0, `${preset.id}: Primary-Kontrast auf ${bg} < 7.0:1`);
      assert.ok(kontrast(t['--sl-text-muted'], bg) >= 4.5, `${preset.id}: Muted-Kontrast auf ${bg} < 4.5:1`);
      assert.ok(kontrast(t['--sl-text-subtle'], bg) >= 4.5, `${preset.id}: Subtle-Kontrast auf ${bg} < 4.5:1`);
    }

    assert.ok(
      kontrast(t['--sl-accent-contrast'], t['--sl-accent']) >= 4.5,
      `${preset.id}: Accent-Button-Kontrast < 4.5:1`
    );
    assert.ok(
      kontrast(t['--sl-accent-contrast'], t['--sl-accent-hover']) >= 4.5,
      `${preset.id}: Accent-Hover-Kontrast < 4.5:1`
    );

    for (const statusToken of ['--sl-danger-text', '--sl-success-text', '--sl-warning-text']) {
      for (const bg of [t['--sl-bg-canvas'], t['--sl-bg-surface']]) {
        assert.ok(
          kontrast(t[statusToken], bg) >= 4.5,
          `${preset.id}: ${statusToken} auf ${bg} < 4.5:1`
        );
      }
    }
  }

  assert.ok(dateiPresets.some((p) => p.colorScheme === 'light'), 'Mindestens ein Light-Theme erforderlich');
  assert.ok(dateiPresets.some((p) => p.colorScheme === 'dark'), 'Mindestens ein Dark-Theme erforderlich');
});

test('dist/client.js ist ein schlankes Headless-ESM-Bundle gegen @sidelineos/plugin-sdk v2.0', async () => {
  const bundleCode = await fs.readFile(path.join(ROOT_DIR, 'dist/client.js'), 'utf8');

  assert.match(bundleCode, /from\s+["']@sidelineos\/plugin-sdk["']/);
  assert.match(bundleCode, /definierePlugin/);
  assert.doesNotMatch(bundleCode, /dangerouslySetInnerHTML/);
  assert.match(bundleCode, /export\s*\{[\s\S]*default[\s\S]*\}/);
});

test('src/sdk.d.ts bildet den SDK-v2.0-Vertrag ab', async () => {
  const sdkTypes = await fs.readFile(path.join(ROOT_DIR, 'src/sdk.d.ts'), 'utf8');
  assert.match(sdkTypes, /SIDELINE_SDK_VERSION:\s*'2\.0'/);
  assert.match(sdkTypes, /'theme:presets'/);
  assert.match(sdkTypes, /interface PluginNavigationManifest/);
  assert.match(sdkTypes, /export function definierePlugin/);
  assert.match(sdkTypes, /themes\?:\s*PluginThemePreset\[\]/);
});

test('Release-Packaging erzeugt valides USTAR .tar.gz mit plugin.json und dist/client.js', async () => {
  const { erzeugeTarGzBuffer } = await import(path.join(ROOT_DIR, 'scripts/pack.mjs'));
  const manifestBuf = await fs.readFile(path.join(ROOT_DIR, 'plugin.json'));
  const clientBuf = await fs.readFile(path.join(ROOT_DIR, 'dist/client.js'));

  const gz = erzeugeTarGzBuffer({
    'plugin.json': manifestBuf,
    'dist/client.js': clientBuf,
  });

  const sha = crypto.createHash('sha256').update(gz).digest('hex');
  assert.match(sha, /^[a-f0-9]{64}$/);

  const tar = zlib.gunzipSync(gz);
  const eintraege = [];
  let offset = 0;

  while (offset + 512 <= tar.length) {
    const header = tar.subarray(offset, offset + 512);
    offset += 512;
    if (header.every((b) => b === 0)) break;

    const name = header.subarray(0, 100).toString('utf8').replace(/\0.*$/, '');
    const size = Number.parseInt(
      header.subarray(124, 136).toString('utf8').replace(/\0.*$/, '').trim(),
      8
    );
    assert.equal(String.fromCharCode(header[156]), '0');
    assert.equal(name.includes('..'), false);
    assert.equal(name.startsWith('/'), false);
    eintraege.push(name);

    offset += Math.ceil(size / 512) * 512;
  }

  assert.deepEqual(eintraege, ['dist/client.js', 'plugin.json']);
});

test('Release-Workflow veröffentlicht SDK-v2.0-Artefakte (themepack.tar.gz + plugin.json)', async () => {
  const workflow = await fs.readFile(path.join(ROOT_DIR, '.github/workflows/release.yml'), 'utf8');
  assert.match(workflow, /npm ci --legacy-peer-deps/);
  assert.match(workflow, /npm install --legacy-peer-deps/);
  assert.match(workflow, /build-release\/\*\.tar\.gz/);
  assert.match(workflow, /build-release\/plugin\.json/);
});
