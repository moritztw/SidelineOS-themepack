import { THEME_SLUG_REGEX } from './themeValidator.ts';

export const THEME_KATALOG_SCHEMA_VERSION = 1 as const;
export const MAX_KATALOG_BYTES = 512 * 1024; // 512 KiB für catalog.json
export const MAX_THEME_JSON_BYTES = 64 * 1024; // 64 KiB je Theme-JSON
export const MAX_THEMES_PRO_KATALOG = 40;

const SEMVER_REGEX = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const SHA256_REGEX = /^[a-f0-9]{64}$/;

export interface ThemeKatalogEintrag {
  id: string;
  name: string;
  beschreibung: string;
  colorScheme: 'light' | 'dark';
  version: string;
  minThemeEngineVersion: number;
  themePath: string;
  sha256: string;
  author?: string;
}

export interface ThemeKatalogDokument {
  schemaVersion: 1;
  generatedAt?: string;
  themes: ThemeKatalogEintrag[];
}

export function istSichererRelativerPfad(pfad: unknown): pfad is string {
  if (typeof pfad !== 'string') return false;
  const trimmed = pfad.trim();
  if (!trimmed || trimmed.length > 200) return false;
  if (trimmed.startsWith('/') || trimmed.includes('\\') || trimmed.includes('\u0000')) {
    return false;
  }
  const segmente = trimmed.split('/');
  if (segmente.some((seg) => !seg || seg === '.' || seg === '..')) {
    return false;
  }
  return true;
}

/**
 * Validiert ein externes `catalog.json`-Dokument nach dem verbindlichen Vertrag (`schemaVersion: 1`).
 */
export function validiereThemeKatalogDokument(raw: unknown): ThemeKatalogDokument {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Katalog-Dokument muss ein JSON-Objekt sein.');
  }

  const dok = raw as Record<string, unknown>;
  if (dok.schemaVersion !== THEME_KATALOG_SCHEMA_VERSION) {
    throw new Error(
      `Nicht unterstützte Katalog-schemaVersion "${String(dok.schemaVersion)}" (erwartet: ${THEME_KATALOG_SCHEMA_VERSION}).`
    );
  }

  if (dok.generatedAt !== undefined && typeof dok.generatedAt !== 'string') {
    throw new Error('Feld "generatedAt" muss ein ISO-String sein.');
  }

  if (!Array.isArray(dok.themes)) {
    throw new Error('Katalog-Dokument benötigt ein "themes"-Array.');
  }

  if (dok.themes.length > MAX_THEMES_PRO_KATALOG) {
    throw new Error(
      `Katalog enthält mehr als ${MAX_THEMES_PRO_KATALOG} Themes (${dok.themes.length}).`
    );
  }

  const geseheneIds = new Set<string>();
  const themes: ThemeKatalogEintrag[] = [];

  for (let i = 0; i < dok.themes.length; i += 1) {
    const eintragRaw = dok.themes[i];
    if (!eintragRaw || typeof eintragRaw !== 'object' || Array.isArray(eintragRaw)) {
      throw new Error(`Katalog-Eintrag #${i} ist kein gültiges Objekt.`);
    }

    const e = eintragRaw as Record<string, unknown>;
    if (typeof e.id !== 'string' || !THEME_SLUG_REGEX.test(e.id)) {
      throw new Error(`Ungültige Theme-ID im Katalog: "${String(e.id)}".`);
    }
    if (geseheneIds.has(e.id)) {
      throw new Error(`Doppelte Theme-ID im Katalog: "${e.id}".`);
    }
    geseheneIds.add(e.id);

    if (typeof e.name !== 'string' || !e.name.trim()) {
      throw new Error(`Theme "${e.id}" benötigt einen Namen.`);
    }
    if (typeof e.beschreibung !== 'string' || !e.beschreibung.trim()) {
      throw new Error(`Theme "${e.id}" benötigt eine "beschreibung".`);
    }
    if (e.colorScheme !== 'light' && e.colorScheme !== 'dark') {
      throw new Error(`Theme "${e.id}" benötigt colorScheme "light" oder "dark".`);
    }
    if (typeof e.version !== 'string' || !SEMVER_REGEX.test(e.version)) {
      throw new Error(`Theme "${e.id}" hat eine ungültige SemVer-Version: "${String(e.version)}".`);
    }

    const minEngine = Number(e.minThemeEngineVersion);
    if (!Number.isInteger(minEngine) || minEngine < 1 || minEngine > 2) {
      throw new Error(
        `Theme "${e.id}" benötigt eine unterstützte minThemeEngineVersion (1 oder 2).`
      );
    }

    if (!istSichererRelativerPfad(e.themePath) || !e.themePath.endsWith('.json')) {
      throw new Error(`Theme "${e.id}" hat einen unsicheren themePath: "${String(e.themePath)}".`);
    }

    if (typeof e.sha256 !== 'string' || !SHA256_REGEX.test(e.sha256)) {
      throw new Error(`Theme "${e.id}" benötigt einen 64-stelligen lowercase SHA-256-Hash.`);
    }

    themes.push({
      id: e.id,
      name: e.name.trim(),
      beschreibung: e.beschreibung.trim(),
      colorScheme: e.colorScheme,
      version: e.version,
      minThemeEngineVersion: minEngine,
      themePath: e.themePath,
      sha256: e.sha256,
      ...(typeof e.author === 'string' && e.author.trim() ? { author: e.author.trim() } : {}),
    });
  }

  return {
    schemaVersion: THEME_KATALOG_SCHEMA_VERSION,
    ...(dok.generatedAt ? { generatedAt: dok.generatedAt } : {}),
    themes,
  };
}

/**
 * Löst einen relativen Theme-Pfad sicher gegen die HTTPS-URL der `catalog.json` auf
 * und verhindert Host-Wechsel sowie Pfad-Traversal.
 */
export function loeseKatalogAssetUrlAuf(catalogUrl: string, relPfad: string): string {
  if (!istSichererRelativerPfad(relPfad)) {
    throw new Error(`Unsicherer relativer Katalog-Pfad: "${relPfad}".`);
  }
  const basis = new URL(catalogUrl);
  if (basis.protocol !== 'https:') {
    throw new Error('Katalog-URLs müssen das https://-Protokoll verwenden.');
  }
  const aufgeloest = new URL(relPfad, basis);
  if (aufgeloest.origin !== basis.origin) {
    throw new Error('Theme-Asset darf den Ursprungs-Host der Katalog-URL nicht verlassen.');
  }
  return aufgeloest.toString();
}
