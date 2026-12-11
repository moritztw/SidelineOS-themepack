import type { PluginThemePreset, SidelineCssToken } from '@sidelineos/plugin-sdk';

export const ALLE_ERFORDERLICHEN_TOKENS_V2: readonly SidelineCssToken[] = [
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

export const ERLAUBTE_THEME_TOKENS = new Set<string>(ALLE_ERFORDERLICHEN_TOKENS_V2);
export const THEME_SLUG_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/;
export const HEX_REGEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

export const ERLAUBTE_CARD_STYLES = new Set(['bordered', 'elevated', 'glass', 'brutalist']);
export const ERLAUBTE_NAV_STYLES = new Set(['underline', 'segmented', 'minimal']);
export const ERLAUBTE_SIDEBAR_STYLES = new Set(['floating', 'docked']);
export const ERLAUBTE_BUTTON_STYLES = new Set(['solid', 'soft', 'outline']);
export const ERLAUBTE_DENSITIES = new Set(['compact', 'comfortable', 'spacious']);
export const ERLAUBTE_SHADOWS = new Set(['none', 'subtle', 'soft', 'crisp', 'hard']);
export const ERLAUBTE_MOTIONS = new Set(['smooth', 'snappy', 'reduced']);
export const ERLAUBTE_BACKDROPS = new Set([
  'none',
  'radial-glow',
  'linear-gradient',
  'subtle-grid',
  'subtle-dots',
]);
export const ERLAUBTE_BORDER_WIDTHS = new Set(['0px', '1px', '1.5px', '2px']);
export const ERLAUBTE_HEADING_WEIGHTS = new Set(['500', '600', '700', '800']);
export const ERLAUBTE_CORE_FONTS = new Set([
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

export function berechneRelativeLuminanzHex(hex: string): number {
  const clean = hex.replace('#', '');
  const expanded =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.slice(0, 6);
  const kanal = (idx: number) => {
    const v = Number.parseInt(expanded.slice(idx, idx + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * kanal(0) + 0.7152 * kanal(2) + 0.0722 * kanal(4);
}

export function berechneKontrast(hexA: string, hexB: string): number {
  const l1 = berechneRelativeLuminanzHex(hexA);
  const l2 = berechneRelativeLuminanzHex(hexB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function pruefePxBereich(wert: unknown, min: number, max: number, label: string): void {
  const match = /^(\d+(?:\.\d+)?)px$/.exec(String(wert));
  if (!match) {
    throw new Error(`${label}: Ungültiger Pixel-Wert "${String(wert)}".`);
  }
  const num = Number(match[1]);
  if (!Number.isFinite(num) || num < min || num > max) {
    throw new Error(`${label}: ${num}px außerhalb [${min}, ${max}].`);
  }
}

function pruefeEmBereich(wert: unknown, min: number, max: number, label: string): void {
  const match = /^(-?\d+(?:\.\d+)?)em$/.exec(String(wert));
  if (!match) {
    throw new Error(`${label}: Ungültiger em-Wert "${String(wert)}".`);
  }
  const num = Number(match[1]);
  if (!Number.isFinite(num) || num < min || num > max) {
    throw new Error(`${label}: ${num}em außerhalb [${min}, ${max}].`);
  }
}

function pruefeOpacityBereich(wert: unknown, min: number, max: number, label: string): void {
  const num = Number(wert);
  if (!Number.isFinite(num) || num < min || num > max) {
    throw new Error(`${label}: ${String(wert)} außerhalb [${min}, ${max}].`);
  }
}

/**
 * Validiert ein Theme-Engine-2.0-Preset streng gegen alle 38 `--sl-*`-Tokens,
 * erlaubte Stil-/Backdrop-Enums, Core-Font-Presets sowie WCAG-AA/AAA-Kontrastgrenzen.
 */
export function validiereThemePresetV2(raw: unknown): PluginThemePreset {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Theme-Definition muss ein JSON-Objekt sein.');
  }

  const preset = raw as Record<string, unknown>;
  const id = typeof preset.id === 'string' ? preset.id.trim() : '';
  if (!THEME_SLUG_REGEX.test(id)) {
    throw new Error(`Ungültige Theme-ID "${String(preset.id)}".`);
  }

  const name = typeof preset.name === 'string' ? preset.name.trim() : '';
  if (!name) {
    throw new Error(`Theme "${id}" benötigt einen Namen.`);
  }

  if (preset.schemaVersion !== 2) {
    throw new Error(`Theme "${id}" benötigt schemaVersion: 2.`);
  }

  if (preset.colorScheme !== 'light' && preset.colorScheme !== 'dark') {
    throw new Error(`Theme "${id}" benötigt colorScheme "light" oder "dark".`);
  }

  if (!preset.tokens || typeof preset.tokens !== 'object' || Array.isArray(preset.tokens)) {
    throw new Error(`Theme "${id}" benötigt ein "tokens"-Objekt.`);
  }
  const tokens = preset.tokens as Record<string, unknown>;

  for (const token of ALLE_ERFORDERLICHEN_TOKENS_V2) {
    if (!Object.prototype.hasOwnProperty.call(tokens, token)) {
      throw new Error(`Theme "${id}" fehlt Pflicht-Token "${token}".`);
    }
  }

  for (const [token, wert] of Object.entries(tokens)) {
    if (!ERLAUBTE_THEME_TOKENS.has(token)) {
      throw new Error(`Theme "${id}" enthält unbekannten CSS-Token "${token}".`);
    }
    if (token === '--sl-color-scheme') {
      if (wert !== preset.colorScheme) {
        throw new Error(`Theme "${id}": --sl-color-scheme muss colorScheme entsprechen.`);
      }
    } else if (token === '--sl-radius-sm') {
      pruefePxBereich(wert, 0, 16, `${id} ${token}`);
    } else if (token === '--sl-radius-md') {
      pruefePxBereich(wert, 0, 20, `${id} ${token}`);
    } else if (token === '--sl-radius-lg') {
      pruefePxBereich(wert, 0, 28, `${id} ${token}`);
    } else if (token === '--sl-accent-bar-height') {
      pruefePxBereich(wert, 2, 4, `${id} ${token}`);
    } else if (token === '--sl-backdrop-blur') {
      pruefePxBereich(wert, 0, 24, `${id} ${token}`);
    } else if (token === '--sl-border-width') {
      if (!ERLAUBTE_BORDER_WIDTHS.has(String(wert))) {
        throw new Error(`Theme "${id}": Ungültige border-width "${String(wert)}".`);
      }
    } else if (token === '--sl-surface-opacity' || token === '--sl-topbar-opacity') {
      pruefeOpacityBereich(wert, 0.72, 1, `${id} ${token}`);
    } else if (token === '--sl-font-weight-heading') {
      if (!ERLAUBTE_HEADING_WEIGHTS.has(String(wert))) {
        throw new Error(`Theme "${id}": Ungültiges font-weight "${String(wert)}".`);
      }
    } else if (token === '--sl-letter-spacing-body') {
      pruefeEmBereich(wert, -0.02, 0.04, `${id} ${token}`);
    } else if (token === '--sl-letter-spacing-heading') {
      pruefeEmBereich(wert, -0.04, 0.04, `${id} ${token}`);
    } else if (!HEX_REGEX.test(String(wert))) {
      throw new Error(`Theme "${id}": Ungültiger Hex-Wert für ${token}: "${String(wert)}".`);
    }
  }

  // Stil-Varianten prüfen
  if (!preset.style || typeof preset.style !== 'object' || Array.isArray(preset.style)) {
    throw new Error(`Theme "${id}" benötigt ein "style"-Objekt.`);
  }
  const style = preset.style as Record<string, unknown>;
  if (!ERLAUBTE_CARD_STYLES.has(String(style.cardStyle))) {
    throw new Error(`Theme "${id}": Ungültiger cardStyle "${String(style.cardStyle)}".`);
  }
  if (!ERLAUBTE_NAV_STYLES.has(String(style.navStyle))) {
    throw new Error(`Theme "${id}": Ungültiger navStyle "${String(style.navStyle)}".`);
  }
  if (!ERLAUBTE_SIDEBAR_STYLES.has(String(style.sidebarStyle))) {
    throw new Error(`Theme "${id}": Ungültiger sidebarStyle "${String(style.sidebarStyle)}".`);
  }
  if (!ERLAUBTE_BUTTON_STYLES.has(String(style.buttonStyle))) {
    throw new Error(`Theme "${id}": Ungültiger buttonStyle "${String(style.buttonStyle)}".`);
  }
  if (!ERLAUBTE_DENSITIES.has(String(style.density))) {
    throw new Error(`Theme "${id}": Ungültige density "${String(style.density)}".`);
  }
  if (!ERLAUBTE_SHADOWS.has(String(style.shadow))) {
    throw new Error(`Theme "${id}": Ungültiger shadow "${String(style.shadow)}".`);
  }
  if (!ERLAUBTE_MOTIONS.has(String(style.motion))) {
    throw new Error(`Theme "${id}": Ungültige motion "${String(style.motion)}".`);
  }

  // Backdrop prüfen
  if (!preset.backdrop || typeof preset.backdrop !== 'object' || Array.isArray(preset.backdrop)) {
    throw new Error(`Theme "${id}" benötigt ein "backdrop"-Objekt.`);
  }
  const backdrop = preset.backdrop as Record<string, unknown>;
  if (!ERLAUBTE_BACKDROPS.has(String(backdrop.type))) {
    throw new Error(`Theme "${id}": Ungültiger backdrop.type "${String(backdrop.type)}".`);
  }
  if (backdrop.type !== 'none') {
    if (backdrop.colorA !== undefined && !HEX_REGEX.test(String(backdrop.colorA))) {
      throw new Error(`Theme "${id}": Ungültige backdrop.colorA "${String(backdrop.colorA)}".`);
    }
    if (backdrop.colorB !== undefined && !HEX_REGEX.test(String(backdrop.colorB))) {
      throw new Error(`Theme "${id}": Ungültige backdrop.colorB "${String(backdrop.colorB)}".`);
    }
    if (backdrop.opacity !== undefined) {
      pruefeOpacityBereich(backdrop.opacity, 0.02, 0.25, `${id} backdrop.opacity`);
    }
    if (backdrop.angle !== undefined) {
      const angle = Number(backdrop.angle);
      if (!Number.isFinite(angle) || angle < 0 || angle > 360) {
        throw new Error(`Theme "${id}": backdrop.angle außerhalb [0, 360].`);
      }
    }
    if (backdrop.scale !== undefined) {
      const scale = Number(backdrop.scale);
      if (!Number.isFinite(scale) || scale < 16 || scale > 64) {
        throw new Error(`Theme "${id}": backdrop.scale außerhalb [16, 64].`);
      }
    }
  }

  // Typografie (erlaubte Core-Font-Presets)
  if (
    !preset.typography ||
    typeof preset.typography !== 'object' ||
    Array.isArray(preset.typography)
  ) {
    throw new Error(`Theme "${id}" benötigt ein "typography"-Objekt.`);
  }
  const typography = preset.typography as Record<string, unknown>;
  for (const slot of ['display', 'sans', 'mono'] as const) {
    if (!ERLAUBTE_CORE_FONTS.has(String(typography[slot]))) {
      throw new Error(
        `Theme "${id}": Nicht erlaubtes Core-Font-Preset "${String(typography[slot])}" für ${slot}.`
      );
    }
  }

  // Externe Katalog-Themes dürfen keine beliebigen lokalen Font-Pfade einschleusen
  if (preset.fonts !== undefined && (!Array.isArray(preset.fonts) || preset.fonts.length > 0)) {
    throw new Error(
      `Theme "${id}": Externe Katalog-Themes dürfen ausschließlich kuratierte Core-Font-Presets verwenden.`
    );
  }

  // WCAG-Kontrastprüfungen (identisch zu Build-Check)
  const t = tokens as Record<SidelineCssToken, string>;
  const flaechen = [
    t['--sl-bg-canvas'],
    t['--sl-bg-surface'],
    t['--sl-bg-topbar'],
    t['--sl-bg-elevated'],
  ];
  for (const bg of flaechen) {
    if (berechneKontrast(t['--sl-text-heading'], bg) < 7.0) {
      throw new Error(`Theme "${id}": Heading-Kontrast auf ${bg} < 7.0:1.`);
    }
    if (berechneKontrast(t['--sl-text-primary'], bg) < 7.0) {
      throw new Error(`Theme "${id}": Primary-Kontrast auf ${bg} < 7.0:1.`);
    }
    if (berechneKontrast(t['--sl-text-muted'], bg) < 4.5) {
      throw new Error(`Theme "${id}": Muted-Kontrast auf ${bg} < 4.5:1.`);
    }
    if (berechneKontrast(t['--sl-text-subtle'], bg) < 4.5) {
      throw new Error(`Theme "${id}": Subtle-Kontrast auf ${bg} < 4.5:1.`);
    }
  }

  if (berechneKontrast(t['--sl-accent-contrast'], t['--sl-accent']) < 4.5) {
    throw new Error(`Theme "${id}": Accent-Button-Kontrast < 4.5:1.`);
  }
  if (berechneKontrast(t['--sl-accent-contrast'], t['--sl-accent-hover']) < 4.5) {
    throw new Error(`Theme "${id}": Accent-Hover-Kontrast < 4.5:1.`);
  }

  for (const statusToken of [
    '--sl-danger-text',
    '--sl-success-text',
    '--sl-warning-text',
    '--sl-info-text',
  ] as const) {
    for (const bg of [t['--sl-bg-canvas'], t['--sl-bg-surface']]) {
      if (berechneKontrast(t[statusToken], bg) < 4.5) {
        throw new Error(`Theme "${id}": ${statusToken} auf ${bg} < 4.5:1.`);
      }
    }
  }

  return {
    id,
    name,
    ...(typeof preset.beschreibung === 'string' && preset.beschreibung.trim()
      ? { beschreibung: preset.beschreibung.trim() }
      : {}),
    schemaVersion: 2,
    colorScheme: preset.colorScheme,
    overrideTeamAccent: Boolean(preset.overrideTeamAccent),
    tokens: t,
    style: preset.style as PluginThemePreset['style'],
    backdrop: preset.backdrop as PluginThemePreset['backdrop'],
    typography: preset.typography as PluginThemePreset['typography'],
  };
}
