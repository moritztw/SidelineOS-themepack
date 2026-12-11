#!/usr/bin/env node
/**
 * Abhängigkeitsfreier Validator für SidelineOS-theme-catalog (schemaVersion: 1).
 *
 * Nutzung:
 *   node scripts/validate-catalog.mjs
 *   node scripts/validate-catalog.mjs --update-hashes
 */
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');
const CATALOG_PATH = path.join(ROOT_DIR, 'catalog.json');
const UPDATE_HASHES = process.argv.includes('--update-hashes');

const MAX_KATALOG_BYTES = 512 * 1024;
const MAX_THEME_BYTES = 64 * 1024;
const MAX_THEMES_PRO_KATALOG = 40;

const THEME_SLUG_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/;
const SEMVER_REGEX = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const SHA256_REGEX = /^[a-f0-9]{64}$/;
const HEX_REGEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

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
const ERLAUBTE_TOKENS = new Set(ALLE_ERFORDERLICHEN_TOKENS_V2);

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

function pruefePx(wert, min, max, label, fehler) {
  const m = /^(\d+(?:\.\d+)?)px$/.exec(String(wert));
  if (!m) {
    fehler.push(`${label}: Ungültiger px-Wert "${wert}"`);
    return;
  }
  const num = Number(m[1]);
  if (num < min || num > max) {
    fehler.push(`${label}: ${num}px außerhalb [${min}, ${max}]`);
  }
}

function pruefeEm(wert, min, max, label, fehler) {
  const m = /^(-?\d+(?:\.\d+)?)em$/.exec(String(wert));
  if (!m) {
    fehler.push(`${label}: Ungültiger em-Wert "${wert}"`);
    return;
  }
  const num = Number(m[1]);
  if (num < min || num > max) {
    fehler.push(`${label}: ${num}em außerhalb [${min}, ${max}]`);
  }
}

function pruefeOpacity(wert, min, max, label, fehler) {
  const num = Number(wert);
  if (!Number.isFinite(num) || num < min || num > max) {
    fehler.push(`${label}: ${wert} außerhalb [${min}, ${max}]`);
  }
}

function pruefeRelativenPfad(relPfad) {
  if (typeof relPfad !== 'string' || !relPfad.trim()) return false;
  if (relPfad.startsWith('/') || relPfad.startsWith('\\')) return false;
  if (relPfad.includes('..') || relPfad.includes('\\') || relPfad.includes('://')) return false;
  if (!relPfad.startsWith('themes/') || !relPfad.endsWith('.json')) return false;
  return true;
}

function validiereThemeJson(preset, erwarteteId, fehler) {
  const p = `[${erwarteteId}]`;
  if (!preset || typeof preset !== 'object' || Array.isArray(preset)) {
    fehler.push(`${p}: Theme-JSON muss ein Objekt sein.`);
    return;
  }

  if (preset.id !== erwarteteId) {
    fehler.push(`${p}: preset.id ("${preset.id}") stimmt nicht mit Katalog-ID überein.`);
  }
  if (preset.schemaVersion !== 2) {
    fehler.push(`${p}: schemaVersion muss 2 sein.`);
  }
  if (typeof preset.name !== 'string' || !preset.name.trim()) {
    fehler.push(`${p}: name fehlt.`);
  }
  if (preset.colorScheme !== 'light' && preset.colorScheme !== 'dark') {
    fehler.push(`${p}: colorScheme muss "light" oder "dark" sein.`);
  }
  if (Object.hasOwn(preset, 'customCss') || Object.hasOwn(preset, 'fonts')) {
    fehler.push(`${p}: Externe Schrift-Dateien oder customCss sind nicht zulässig.`);
  }

  const tokens = preset.tokens;
  if (!tokens || typeof tokens !== 'object' || Array.isArray(tokens)) {
    fehler.push(`${p}: tokens fehlt.`);
    return;
  }

  for (const token of ALLE_ERFORDERLICHEN_TOKENS_V2) {
    if (!Object.hasOwn(tokens, token)) {
      fehler.push(`${p}: Pflicht-Token "${token}" fehlt.`);
    }
  }

  for (const [token, wert] of Object.entries(tokens)) {
    if (!ERLAUBTE_TOKENS.has(token)) {
      fehler.push(`${p}: Unbekannter Token "${token}".`);
      continue;
    }
    if (token === '--sl-color-scheme') {
      if (wert !== preset.colorScheme) {
        fehler.push(`${p}: --sl-color-scheme ("${wert}") != colorScheme ("${preset.colorScheme}").`);
      }
    } else if (token === '--sl-radius-sm') {
      pruefePx(wert, 0, 16, `${p} ${token}`, fehler);
    } else if (token === '--sl-radius-md') {
      pruefePx(wert, 0, 20, `${p} ${token}`, fehler);
    } else if (token === '--sl-radius-lg') {
      pruefePx(wert, 0, 28, `${p} ${token}`, fehler);
    } else if (token === '--sl-accent-bar-height') {
      pruefePx(wert, 2, 4, `${p} ${token}`, fehler);
    } else if (token === '--sl-backdrop-blur') {
      pruefePx(wert, 0, 24, `${p} ${token}`, fehler);
    } else if (token === '--sl-border-width') {
      if (!ERLAUBTE_BORDER_WIDTHS.has(wert)) {
        fehler.push(`${p}: Ungültige --sl-border-width "${wert}".`);
      }
    } else if (token === '--sl-surface-opacity' || token === '--sl-topbar-opacity') {
      pruefeOpacity(wert, 0.72, 1, `${p} ${token}`, fehler);
    } else if (token === '--sl-font-weight-heading') {
      if (!ERLAUBTE_HEADING_WEIGHTS.has(wert)) {
        fehler.push(`${p}: Ungültiges --sl-font-weight-heading "${wert}".`);
      }
    } else if (token === '--sl-letter-spacing-body') {
      pruefeEm(wert, -0.02, 0.04, `${p} ${token}`, fehler);
    } else if (token === '--sl-letter-spacing-heading') {
      pruefeEm(wert, -0.04, 0.04, `${p} ${token}`, fehler);
    } else if (!HEX_REGEX.test(String(wert))) {
      fehler.push(`${p}: Ungültiger Hex-Wert für ${token}: "${wert}".`);
    }
  }

  const style = preset.style;
  if (!style || typeof style !== 'object') {
    fehler.push(`${p}: style fehlt.`);
  } else {
    if (!ERLAUBTE_CARD_STYLES.has(style.cardStyle)) fehler.push(`${p}: Ungültiger cardStyle.`);
    if (!ERLAUBTE_NAV_STYLES.has(style.navStyle)) fehler.push(`${p}: Ungültiger navStyle.`);
    if (!ERLAUBTE_SIDEBAR_STYLES.has(style.sidebarStyle)) fehler.push(`${p}: Ungültiger sidebarStyle.`);
    if (!ERLAUBTE_BUTTON_STYLES.has(style.buttonStyle)) fehler.push(`${p}: Ungültiger buttonStyle.`);
    if (!ERLAUBTE_DENSITIES.has(style.density)) fehler.push(`${p}: Ungültige density.`);
    if (!ERLAUBTE_SHADOWS.has(style.shadow)) fehler.push(`${p}: Ungültiger shadow.`);
    if (!ERLAUBTE_MOTIONS.has(style.motion)) fehler.push(`${p}: Ungültige motion.`);
  }

  const backdrop = preset.backdrop;
  if (!backdrop || typeof backdrop !== 'object') {
    fehler.push(`${p}: backdrop fehlt.`);
  } else if (!ERLAUBTE_BACKDROPS.has(backdrop.type)) {
    fehler.push(`${p}: Ungültiger backdrop.type "${backdrop.type}".`);
  } else if (backdrop.type !== 'none') {
    if (backdrop.colorA !== undefined && !HEX_REGEX.test(String(backdrop.colorA))) {
      fehler.push(`${p}: Ungültige backdrop.colorA.`);
    }
    if (backdrop.colorB !== undefined && !HEX_REGEX.test(String(backdrop.colorB))) {
      fehler.push(`${p}: Ungültige backdrop.colorB.`);
    }
    if (backdrop.opacity !== undefined) {
      pruefeOpacity(backdrop.opacity, 0.02, 0.25, `${p} backdrop.opacity`, fehler);
    }
    if (backdrop.scale !== undefined && (backdrop.scale < 16 || backdrop.scale > 64)) {
      fehler.push(`${p}: backdrop.scale außerhalb [16, 64].`);
    }
  }

  const typo = preset.typography;
  if (!typo || typeof typo !== 'object') {
    fehler.push(`${p}: typography fehlt.`);
  } else {
    for (const slot of ['display', 'sans', 'mono']) {
      if (!ERLAUBTE_CORE_FONTS.has(typo[slot])) {
        fehler.push(`${p}: Unbekanntes Core-Font-Preset "${typo[slot]}" für typography.${slot}.`);
      }
    }
  }

  // WCAG-Kontrastprüfungen
  const flaechen = [
    tokens['--sl-bg-canvas'],
    tokens['--sl-bg-surface'],
    tokens['--sl-bg-topbar'],
    tokens['--sl-bg-elevated'],
  ];
  if (flaechen.every((c) => HEX_REGEX.test(String(c)))) {
    for (const bg of flaechen) {
      if (HEX_REGEX.test(String(tokens['--sl-text-heading'])) && kontrast(tokens['--sl-text-heading'], bg) < 7.0) {
        fehler.push(`${p}: Heading-Kontrast auf ${bg} < 7.0:1.`);
      }
      if (HEX_REGEX.test(String(tokens['--sl-text-primary'])) && kontrast(tokens['--sl-text-primary'], bg) < 7.0) {
        fehler.push(`${p}: Primary-Kontrast auf ${bg} < 7.0:1.`);
      }
      if (HEX_REGEX.test(String(tokens['--sl-text-muted'])) && kontrast(tokens['--sl-text-muted'], bg) < 4.5) {
        fehler.push(`${p}: Muted-Kontrast auf ${bg} < 4.5:1.`);
      }
      if (HEX_REGEX.test(String(tokens['--sl-text-subtle'])) && kontrast(tokens['--sl-text-subtle'], bg) < 4.5) {
        fehler.push(`${p}: Subtle-Kontrast auf ${bg} < 4.5:1.`);
      }
    }
    if (
      HEX_REGEX.test(String(tokens['--sl-accent'])) &&
      HEX_REGEX.test(String(tokens['--sl-accent-contrast'])) &&
      kontrast(tokens['--sl-accent-contrast'], tokens['--sl-accent']) < 4.5
    ) {
      fehler.push(`${p}: Accent-Button-Kontrast < 4.5:1.`);
    }
    if (
      HEX_REGEX.test(String(tokens['--sl-accent-hover'])) &&
      HEX_REGEX.test(String(tokens['--sl-accent-contrast'])) &&
      kontrast(tokens['--sl-accent-contrast'], tokens['--sl-accent-hover']) < 4.5
    ) {
      fehler.push(`${p}: Accent-Hover-Kontrast < 4.5:1.`);
    }
    for (const statusToken of [
      '--sl-danger-text',
      '--sl-success-text',
      '--sl-warning-text',
      '--sl-info-text',
    ]) {
      for (const bg of [tokens['--sl-bg-canvas'], tokens['--sl-bg-surface']]) {
        if (HEX_REGEX.test(String(tokens[statusToken])) && kontrast(tokens[statusToken], bg) < 4.5) {
          fehler.push(`${p}: ${statusToken} auf ${bg} < 4.5:1.`);
        }
      }
    }
  }
}

async function main() {
  const fehler = [];
  const rawBuf = await fs.readFile(CATALOG_PATH);
  if (rawBuf.byteLength > MAX_KATALOG_BYTES) {
    fehler.push(`catalog.json überschreitet ${MAX_KATALOG_BYTES} Bytes.`);
  }

  const katalog = JSON.parse(rawBuf.toString('utf8'));
  if (katalog.schemaVersion !== 1) {
    fehler.push(`catalog.json: schemaVersion muss 1 sein (ist ${katalog.schemaVersion}).`);
  }
  if (!Array.isArray(katalog.themes)) {
    fehler.push('catalog.json: themes muss ein Array sein.');
  } else if (katalog.themes.length > MAX_THEMES_PRO_KATALOG) {
    fehler.push(`catalog.json: Maximal ${MAX_THEMES_PRO_KATALOG} Themes erlaubt.`);
  }

  const geseheneIds = new Set();
  const referenzierteDateien = new Set();
  let hashesAktualisiert = 0;

  for (const eintrag of katalog.themes ?? []) {
    if (!THEME_SLUG_REGEX.test(String(eintrag.id ?? ''))) {
      fehler.push(`Ungültige Katalog-Theme-ID: "${eintrag.id}"`);
      continue;
    }
    if (geseheneIds.has(eintrag.id)) {
      fehler.push(`Doppelte Katalog-Theme-ID: "${eintrag.id}"`);
      continue;
    }
    geseheneIds.add(eintrag.id);

    if (typeof eintrag.name !== 'string' || !eintrag.name.trim()) {
      fehler.push(`[${eintrag.id}]: name fehlt in catalog.json.`);
    }
    if (typeof eintrag.beschreibung !== 'string' || !eintrag.beschreibung.trim()) {
      fehler.push(`[${eintrag.id}]: beschreibung fehlt in catalog.json.`);
    }
    if (eintrag.colorScheme !== 'light' && eintrag.colorScheme !== 'dark') {
      fehler.push(`[${eintrag.id}]: colorScheme muss "light" oder "dark" sein.`);
    }
    if (!SEMVER_REGEX.test(String(eintrag.version ?? ''))) {
      fehler.push(`[${eintrag.id}]: version ("${eintrag.version}") ist kein gültiges SemVer.`);
    }
    if (eintrag.minThemeEngineVersion !== 2) {
      fehler.push(`[${eintrag.id}]: minThemeEngineVersion muss 2 sein.`);
    }
    if (!pruefeRelativenPfad(eintrag.themePath)) {
      fehler.push(`[${eintrag.id}]: Ungültiger themePath "${eintrag.themePath}".`);
      continue;
    }
    if (eintrag.themePath !== `themes/${eintrag.id}.json`) {
      fehler.push(
        `[${eintrag.id}]: themePath "${eintrag.themePath}" muss exakt "themes/${eintrag.id}.json" entsprechen.`
      );
    }

    const vollPfad = path.resolve(ROOT_DIR, eintrag.themePath);
    if (!vollPfad.startsWith(path.join(ROOT_DIR, 'themes') + path.sep)) {
      fehler.push(`[${eintrag.id}]: Pfad-Traversal erkannt: "${eintrag.themePath}".`);
      continue;
    }
    referenzierteDateien.add(path.basename(vollPfad));

    let themeBuf;
    try {
      themeBuf = await fs.readFile(vollPfad);
    } catch {
      fehler.push(`[${eintrag.id}]: Theme-Datei nicht gefunden: ${eintrag.themePath}`);
      continue;
    }

    if (themeBuf.byteLength > MAX_THEME_BYTES) {
      fehler.push(`[${eintrag.id}]: Datei überschreitet ${MAX_THEME_BYTES} Bytes.`);
    }

    const berechnet = crypto.createHash('sha256').update(themeBuf).digest('hex');
    if (UPDATE_HASHES) {
      if (eintrag.sha256 !== berechnet) {
        eintrag.sha256 = berechnet;
        hashesAktualisiert += 1;
      }
    } else if (!SHA256_REGEX.test(String(eintrag.sha256 ?? ''))) {
      fehler.push(`[${eintrag.id}]: Ungültiges sha256-Format in catalog.json.`);
    } else if (eintrag.sha256 !== berechnet) {
      fehler.push(
        `[${eintrag.id}]: SHA-256 stimmt nicht überein (catalog.json: ${eintrag.sha256}, Datei: ${berechnet}). Bitte \`node scripts/validate-catalog.mjs --update-hashes\` ausführen.`
      );
    }

    let preset;
    try {
      preset = JSON.parse(themeBuf.toString('utf8'));
    } catch (err) {
      fehler.push(`[${eintrag.id}]: Ungültiges JSON: ${err instanceof Error ? err.message : String(err)}`);
      continue;
    }

    if (preset.colorScheme !== eintrag.colorScheme) {
      fehler.push(`[${eintrag.id}]: colorScheme weicht zwischen catalog.json und Theme-Datei ab.`);
    }
    if (preset.name !== eintrag.name) {
      fehler.push(`[${eintrag.id}]: name weicht zwischen catalog.json und Theme-Datei ab.`);
    }

    validiereThemeJson(preset, eintrag.id, fehler);
  }

  // Prüfen, ob verwaiste Theme-Dateien in themes/ liegen
  const vorhandeneDateien = await fs.readdir(path.join(ROOT_DIR, 'themes'), { withFileTypes: true });
  for (const eintrag of vorhandeneDateien) {
    if (!eintrag.isFile()) continue;
    if (eintrag.name.startsWith('_')) continue;
    if (!eintrag.name.endsWith('.json')) {
      fehler.push(`Unerwartete Datei in themes/: ${eintrag.name}`);
      continue;
    }
    if (!referenzierteDateien.has(eintrag.name)) {
      fehler.push(`Theme-Datei themes/${eintrag.name} ist nicht in catalog.json registriert.`);
    }
  }

  if (fehler.length > 0) {
    console.error(`Katalog-Validierung fehlgeschlagen (${fehler.length} Fehler):`);
    for (const msg of fehler) {
      console.error(`  - ${msg}`);
    }
    process.exit(1);
  }

  if (UPDATE_HASHES && hashesAktualisiert > 0) {
    katalog.generatedAt = new Date().toISOString();
    await fs.writeFile(CATALOG_PATH, `${JSON.stringify(katalog, null, 2)}\n`, 'utf8');
    console.log(`catalog.json aktualisiert: ${hashesAktualisiert} SHA-256-Hash(es) geschrieben.`);
  }

  console.log(
    `Katalog gültig: ${katalog.themes.length} Themes geprüft (Schema v${katalog.schemaVersion}, Theme Engine 2.0, WCAG & SHA-256 OK).`
  );
}

main().catch((err) => {
  console.error('Unerwarteter Fehler bei der Katalog-Validierung:', err);
  process.exit(1);
});
