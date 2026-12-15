import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import zlib from 'node:zlib';
import { ladeThemeDateien } from '../scripts/sync-themes.mjs';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');

const GUELTIGE_PERMISSIONS_V3 = new Set([
  'db:plugin-schema',
  'storage:user-rw',
  'storage:space-rw',
  'notifications:send',
  'notifications:channel',
  'share:public-links',
  'grants:manage',
  'metrics:emit',
  'theme:presets',
  'ui:home-widget',
  'ui:profile-tab',
  'ui:entity-slot',
  'ui:account-panel',
  'ui:space-panel',
  'ui:system-panel',
  'storage:provider',
  'storage:driver',
  'core:org-manage',
  'core:users-manage',
  'core:plugins-manage',
  'core:storage-quota-manage',
  'core:storage-nodes-manage',
  'core:analytics-read',
  'core:space-lock',
  'public:routes',
  'dev:git-install',
]);

const GUELTIGE_CATALOG_CATEGORIES_V3 = new Set([
  'core',
  'dev',
  'tactics',
  'creation',
  'organisation',
  'community',
  'data',
]);

const GUELTIGE_ICONS_V3 = new Set([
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
  'calendar',
  'bar-chart-3',
  'activity',
  'share-2',
  'clock',
  'file-text',
  'globe',
  'palette',
]);

const ALLE_ERFORDERLICHEN_TOKENS_V2 = [
  '--sl-color-scheme',
  '--sl-bg-canvas',
  '--sl-bg-topbar',
  '--sl-bg-surface',
  '--sl-bg-elevated',
  '--sl-bg-hover',
  '--sl-bg-active',
  '--sl-bg-overlay',
  '--sl-border',
  '--sl-border-strong',
  '--sl-text-heading',
  '--sl-text-primary',
  '--sl-text-muted',
  '--sl-text-subtle',
  '--sl-accent',
  '--sl-accent-hover',
  '--sl-accent-contrast',
  '--sl-accent-soft',
  '--sl-ring-focus',
  '--sl-danger',
  '--sl-danger-text',
  '--sl-success',
  '--sl-success-text',
  '--sl-warning',
  '--sl-warning-text',
  '--sl-info',
  '--sl-info-text',
  '--sl-radius-sm',
  '--sl-radius-md',
  '--sl-radius-lg',
  '--sl-border-width',
  '--sl-accent-bar-height',
  '--sl-backdrop-blur',
  '--sl-surface-opacity',
  '--sl-topbar-opacity',
  '--sl-font-weight-heading',
  '--sl-letter-spacing-body',
  '--sl-letter-spacing-heading',
];

const ERLAUBTE_THEME_TOKENS = new Set(ALLE_ERFORDERLICHEN_TOKENS_V2);
const THEME_SLUG_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/;
const HEX_REGEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

const ERLAUBTE_CARD_STYLES = new Set(['bordered', 'elevated', 'glass', 'brutalist']);
const ERLAUBTE_NAV_STYLES = new Set(['underline', 'segmented', 'minimal']);
const ERLAUBTE_SIDEBAR_STYLES = new Set(['floating', 'docked']);
const ERLAUBTE_BUTTON_STYLES = new Set(['solid', 'soft', 'outline']);
const ERLAUBTE_DENSITIES = new Set(['compact', 'comfortable', 'spacious']);
const ERLAUBTE_SHADOWS = new Set(['none', 'subtle', 'soft', 'crisp', 'hard']);
const ERLAUBTE_MOTIONS = new Set(['smooth', 'snappy', 'reduced']);
const ERLAUBTE_BACKDROPS = new Set([
  'none',
  'radial-glow',
  'linear-gradient',
  'subtle-grid',
  'subtle-dots',
]);
const ERLAUBTE_BORDER_WIDTHS = new Set(['0px', '1px', '1.5px', '2px']);
const ERLAUBTE_HEADING_WEIGHTS = new Set(['500', '600', '700', '800']);
const ERLAUBTE_CORE_FONTS = new Set([
  'plus-jakarta-sans',
  'dm-sans',
  'manrope',
  'outfit',
  'bricolage-grotesque',
  'barlow-condensed',
  'public-sans',
  'fraunces',
  'lora',
  'jetbrains-mono',
  'ibm-plex-mono',
  'system-sans',
  'system-serif',
  'system-mono',
]);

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

function pruefePxBereich(wert, min, max, label) {
  const match = /^(\d+(?:\.\d+)?)px$/.exec(String(wert));
  assert.ok(match, `${label}: Ungültiger Pixel-Wert "${wert}"`);
  const num = Number(match[1]);
  assert.ok(num >= min && num <= max, `${label}: ${num}px außerhalb [${min}, ${max}]`);
}

function pruefeEmBereich(wert, min, max, label) {
  const match = /^(-?\d+(?:\.\d+)?)em$/.exec(String(wert));
  assert.ok(match, `${label}: Ungültiger em-Wert "${wert}"`);
  const num = Number(match[1]);
  assert.ok(num >= min && num <= max, `${label}: ${num}em außerhalb [${min}, ${max}]`);
}

function pruefeOpacityBereich(wert, min, max, label) {
  const num = Number(wert);
  assert.ok(Number.isFinite(num) && num >= min && num <= max, `${label}: ${wert} außerhalb [${min}, ${max}]`);
}

test('plugin.json erfüllt alle SDK-v3.0-Validierungsregeln von SidelineOS-Core v0.3.0+', async () => {
  const raw = await fs.readFile(path.join(ROOT_DIR, 'plugin.json'), 'utf8');
  const manifest = JSON.parse(raw);

  assert.equal(manifest.id, 'themepack');
  assert.match(manifest.id, /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/);
  assert.ok(manifest.name.trim().length > 0);
  assert.equal(manifest.version, '0.5.0');
  assert.equal(manifest.sdkVersion, '3.0');
  assert.equal(manifest.minCoreVersion, '0.3.0');
  assert.equal(manifest.catalogCategory, 'core');
  assert.ok(GUELTIGE_CATALOG_CATEGORIES_V3.has(manifest.catalogCategory));
  assert.equal(manifest.author, 'moritztw');
  assert.equal(manifest.repositoryUrl, 'https://github.com/moritztw/SidelineOS-themepack');
  assert.ok(GUELTIGE_ICONS_V3.has(manifest.icon));

  assert.deepEqual(manifest.permissions, ['theme:presets', 'db:plugin-schema', 'ui:system-panel']);
  for (const perm of manifest.permissions) {
    assert.ok(GUELTIGE_PERMISSIONS_V3.has(perm), `Unbekannte SDK-v3-Permission: ${perm}`);
  }

  assert.deepEqual(manifest.navigation, {
    surface: 'headless',
    scopes: ['global'],
    settingsPanels: [
      {
        id: 'theme-catalog',
        target: 'system',
        group: 'Erscheinungsbild',
        label: 'Theme-Katalog',
        labelEn: 'Theme Catalog',
        routeSegment: 'theme-catalog',
      },
    ],
  });

  for (const altFeld of ['autor', 'status', 'standardAktiviert', 'hideHubTile', 'dbPrefix', 'settingsAnker']) {
    assert.equal(Object.hasOwn(manifest, altFeld), false, `Veraltetes v1-Feld gefunden: ${altFeld}`);
  }
});

test('Alle Theme-Dateien in themes/*.json erfüllen Theme Engine 2.0 (38 Tokens, Stil, Backdrop, Typografie, WCAG) und sind synchron zu plugin.json', async () => {
  const dateiPresets = await ladeThemeDateien(path.join(ROOT_DIR, 'themes'));
  const manifest = JSON.parse(await fs.readFile(path.join(ROOT_DIR, 'plugin.json'), 'utf8'));

  assert.ok(Array.isArray(manifest.themes), 'manifest.themes muss ein Array sein');
  assert.deepEqual(
    manifest.themes,
    dateiPresets,
    'plugin.json ist nicht synchron zu themes/*.json — bitte `npm run sync:themes` ausführen'
  );
  assert.equal(dateiPresets.length, 9, 'ThemePack v0.3.0 enthält 9 kuratierte Presets');
  assert.ok(dateiPresets.length <= 20, 'Maximal 20 Presets pro Plugin erlaubt');

  const geseheneIds = new Set();
  for (const preset of dateiPresets) {
    assert.match(preset.id, THEME_SLUG_REGEX, `Ungültige Theme-ID: ${preset.id}`);
    assert.equal(geseheneIds.has(preset.id), false, `Doppelte Theme-ID: ${preset.id}`);
    geseheneIds.add(preset.id);

    assert.equal(preset.schemaVersion, 2, `${preset.id}: schemaVersion muss 2 sein`);
    assert.ok(typeof preset.name === 'string' && preset.name.trim().length > 0);
    assert.ok(preset.colorScheme === 'dark' || preset.colorScheme === 'light');
    assert.equal(typeof preset.tokens, 'object');

    for (const token of ALLE_ERFORDERLICHEN_TOKENS_V2) {
      assert.ok(Object.hasOwn(preset.tokens, token), `Preset "${preset.id}" fehlt Token "${token}"`);
    }

    for (const [token, wert] of Object.entries(preset.tokens)) {
      assert.ok(ERLAUBTE_THEME_TOKENS.has(token), `Unbekannter CSS-Token: ${token}`);
      if (token === '--sl-color-scheme') {
        assert.equal(wert, preset.colorScheme, `--sl-color-scheme muss colorScheme entsprechen (${preset.id})`);
      } else if (token === '--sl-radius-sm') {
        pruefePxBereich(wert, 0, 16, `${preset.id} ${token}`);
      } else if (token === '--sl-radius-md') {
        pruefePxBereich(wert, 0, 20, `${preset.id} ${token}`);
      } else if (token === '--sl-radius-lg') {
        pruefePxBereich(wert, 0, 28, `${preset.id} ${token}`);
      } else if (token === '--sl-accent-bar-height') {
        pruefePxBereich(wert, 2, 4, `${preset.id} ${token}`);
      } else if (token === '--sl-backdrop-blur') {
        pruefePxBereich(wert, 0, 24, `${preset.id} ${token}`);
      } else if (token === '--sl-border-width') {
        assert.ok(ERLAUBTE_BORDER_WIDTHS.has(wert), `${preset.id}: Ungültige border-width "${wert}"`);
      } else if (token === '--sl-surface-opacity' || token === '--sl-topbar-opacity') {
        pruefeOpacityBereich(wert, 0.72, 1, `${preset.id} ${token}`);
      } else if (token === '--sl-font-weight-heading') {
        assert.ok(ERLAUBTE_HEADING_WEIGHTS.has(wert), `${preset.id}: Ungültiges font-weight "${wert}"`);
      } else if (token === '--sl-letter-spacing-body') {
        pruefeEmBereich(wert, -0.02, 0.04, `${preset.id} ${token}`);
      } else if (token === '--sl-letter-spacing-heading') {
        pruefeEmBereich(wert, -0.04, 0.04, `${preset.id} ${token}`);
      } else {
        assert.match(String(wert), HEX_REGEX, `Ungültiger Hex-Wert für ${token} in ${preset.id}: ${wert}`);
      }
    }

    // Deklarative Stil-Varianten (Theme Engine 2.0)
    assert.ok(preset.style && typeof preset.style === 'object', `${preset.id}: style fehlt`);
    assert.ok(ERLAUBTE_CARD_STYLES.has(preset.style.cardStyle), `${preset.id}: ungültiger cardStyle`);
    assert.ok(ERLAUBTE_NAV_STYLES.has(preset.style.navStyle), `${preset.id}: ungültiger navStyle`);
    assert.ok(ERLAUBTE_SIDEBAR_STYLES.has(preset.style.sidebarStyle), `${preset.id}: ungültiger sidebarStyle`);
    assert.ok(ERLAUBTE_BUTTON_STYLES.has(preset.style.buttonStyle), `${preset.id}: ungültiger buttonStyle`);
    assert.ok(ERLAUBTE_DENSITIES.has(preset.style.density), `${preset.id}: ungültige density`);
    assert.ok(ERLAUBTE_SHADOWS.has(preset.style.shadow), `${preset.id}: ungültiger shadow`);
    assert.ok(ERLAUBTE_MOTIONS.has(preset.style.motion), `${preset.id}: ungültige motion`);

    // Backdrop-Konfiguration
    assert.ok(preset.backdrop && typeof preset.backdrop === 'object', `${preset.id}: backdrop fehlt`);
    assert.ok(ERLAUBTE_BACKDROPS.has(preset.backdrop.type), `${preset.id}: ungültiger backdrop.type`);
    if (preset.backdrop.type !== 'none') {
      if (preset.backdrop.colorA !== undefined) {
        assert.match(preset.backdrop.colorA, HEX_REGEX, `${preset.id}: ungültige backdrop.colorA`);
      }
      if (preset.backdrop.colorB !== undefined) {
        assert.match(preset.backdrop.colorB, HEX_REGEX, `${preset.id}: ungültige backdrop.colorB`);
      }
      if (preset.backdrop.opacity !== undefined) {
        pruefeOpacityBereich(preset.backdrop.opacity, 0.02, 0.25, `${preset.id} backdrop.opacity`);
      }
      if (preset.backdrop.scale !== undefined) {
        assert.ok(
          preset.backdrop.scale >= 16 && preset.backdrop.scale <= 64,
          `${preset.id}: backdrop.scale außerhalb [16, 64]`
        );
      }
    }

    // Typografie (nur erlaubte Core-Font-Presets)
    assert.ok(preset.typography && typeof preset.typography === 'object', `${preset.id}: typography fehlt`);
    for (const slot of ['display', 'sans', 'mono']) {
      assert.ok(
        ERLAUBTE_CORE_FONTS.has(preset.typography[slot]),
        `${preset.id}: unbekanntes Core-Font-Preset "${preset.typography[slot]}" für ${slot}`
      );
    }

    // WCAG-Kontrastprüfungen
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

    for (const statusToken of ['--sl-danger-text', '--sl-success-text', '--sl-warning-text', '--sl-info-text']) {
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

test('dist/client.js, dist/client.css und dist/server.js sind saubere SDK-v3.0-Bundles', async () => {
  const clientCode = await fs.readFile(path.join(ROOT_DIR, 'dist/client.js'), 'utf8');
  assert.match(clientCode, /from\s+["']@sidelineos\/plugin-sdk["']/);
  assert.match(clientCode, /definierePlugin/);
  assert.doesNotMatch(clientCode, /dangerouslySetInnerHTML/);
  assert.match(clientCode, /export\s*\{[\s\S]*default[\s\S]*\}/);

  const clientCss = await fs.readFile(path.join(ROOT_DIR, 'dist/client.css'), 'utf8');
  assert.match(clientCss, /\.sideline-themepack-root/);
  assert.doesNotMatch(clientCss, /:root,\s*:host\s*\{/);

  const serverCode = await fs.readFile(path.join(ROOT_DIR, 'dist/server.js'), 'utf8');
  assert.match(serverCode, /theme_catalog_sources/);
  assert.match(serverCode, /cached_catalog_themes/);
  assert.match(serverCode, /export\s*\{[\s\S]*default[\s\S]*\}/);
});

test('src/sdk.d.ts bildet SDK v3.0 inkl. Unified Space Model & Theme Engine 2.0 vollständig ab', async () => {
  const sdkTypes = await fs.readFile(path.join(ROOT_DIR, 'src/sdk.d.ts'), 'utf8');
  assert.match(sdkTypes, /SIDELINE_SDK_VERSION:\s*'3\.0'/);
  assert.match(sdkTypes, /export type PluginCatalogCategory/);
  assert.match(sdkTypes, /export interface SpaceKontext/);
  assert.match(sdkTypes, /listThemePresets\?:/);
  assert.match(sdkTypes, /'theme:presets'/);
  assert.match(sdkTypes, /interface PluginThemeStyleConfig/);
  assert.match(sdkTypes, /interface PluginThemeBackdropConfig/);
  assert.match(sdkTypes, /interface PluginThemeTypographyConfig/);
  assert.match(sdkTypes, /'--sl-radius-lg'/);
  assert.match(sdkTypes, /'--sl-backdrop-blur'/);
  assert.match(sdkTypes, /export function definierePlugin/);
});

test('Release-Packaging erzeugt valides USTAR .tar.gz mit plugin.json, dist/* und migrations/*', async () => {
  const { erzeugeTarGzBuffer } = await import(path.join(ROOT_DIR, 'scripts/pack.mjs'));
  const manifestBuf = await fs.readFile(path.join(ROOT_DIR, 'plugin.json'));
  const clientBuf = await fs.readFile(path.join(ROOT_DIR, 'dist/client.js'));
  const clientCssBuf = await fs.readFile(path.join(ROOT_DIR, 'dist/client.css'));
  const serverBuf = await fs.readFile(path.join(ROOT_DIR, 'dist/server.js'));
  const migrationBuf = await fs.readFile(path.join(ROOT_DIR, 'migrations/001_themepack_schema.sql'));

  const gz = erzeugeTarGzBuffer({
    'plugin.json': manifestBuf,
    'dist/client.js': clientBuf,
    'dist/client.css': clientCssBuf,
    'dist/server.js': serverBuf,
    'migrations/001_themepack_schema.sql': migrationBuf,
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

  assert.deepEqual(eintraege, [
    'dist/client.css',
    'dist/client.js',
    'dist/server.js',
    'migrations/001_themepack_schema.sql',
    'plugin.json',
  ]);
});

test('Release-Workflow veröffentlicht SDK-v3.0-Artefakte (themepack.tar.gz + plugin.json)', async () => {
  const workflow = await fs.readFile(path.join(ROOT_DIR, '.github/workflows/release.yml'), 'utf8');
  assert.match(workflow, /npm ci --legacy-peer-deps/);
  assert.match(workflow, /npm install --legacy-peer-deps/);
  assert.match(workflow, /build-release\/\*\.tar\.gz/);
  assert.match(workflow, /build-release\/plugin\.json/);
});

test('Docs-as-Code-Standard erfüllt (4 Sektionen mit Frontmatter, Logo, README & sync-docs.yml)', async () => {
  const logo = await fs.readFile(path.join(ROOT_DIR, 'docs/assets/sidelineos-logo.svg'), 'utf8');
  assert.match(logo, /<svg[\s\S]*Sideline[\s\S]*OS/);

  const sektionen = [
    ['01-ueberblick.md', 'ueberblick'],
    ['02-nutzer-dokumentation.md', 'nutzer'],
    ['03-administration.md', 'administration'],
    ['04-entwicklung.md', 'entwicklung'],
  ];

  for (const [datei, section] of sektionen) {
    const inhalt = await fs.readFile(path.join(ROOT_DIR, 'docs', datei), 'utf8');
    assert.match(inhalt, /^---\n[\s\S]+?\n---/, `${datei}: YAML-Frontmatter fehlt`);
    assert.match(inhalt, new RegExp(`section:\\s*${section}`), `${datei}: section muss ${section} sein`);
    assert.match(inhalt, /pluginId:\s*"themepack"/, `${datei}: pluginId fehlt`);
    assert.match(inhalt, /category:\s*"core"/, `${datei}: category muss "core" sein`);
  }

  const readme = await fs.readFile(path.join(ROOT_DIR, 'README.md'), 'utf8');
  assert.match(readme, /docs\/assets\/sidelineos-logo\.svg/);
  assert.match(readme, /SDK:\s*\*\*`v3\.0`\*\*/);
  assert.match(readme, /Transparenzhinweis zur Entwicklung/);

  const syncWorkflow = await fs.readFile(
    path.join(ROOT_DIR, '.github/workflows/sync-docs.yml'),
    'utf8'
  );
  assert.match(syncWorkflow, /TARGET_REPO:\s*moritztw\/SidelineOS/);
  assert.match(syncWorkflow, /DOC_SLUG:\s*themepack/);
  assert.match(syncWorkflow, /rsync -a --delete/);
});
