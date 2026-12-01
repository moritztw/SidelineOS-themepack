import type {
  CoreFontPresetId,
  PluginThemeBackdropConfig,
  PluginThemePreset,
  PluginThemeStyleConfig,
  SidelineCssToken,
  SidelinePlugin,
  ThemeShadowPreset,
} from '@sidelineos/plugin-sdk';

export interface TeamAkzentTokens {
  '--sl-accent': string;
  '--sl-accent-hover': string;
  '--sl-accent-contrast': '#0B0E11' | '#FFFFFF';
  '--sl-accent-soft': string;
  '--sl-ring-focus': string;
}

export const SIDELINE_SDK_VERSION = '2.0' as const;

export function definierePlugin(plugin: SidelinePlugin): SidelinePlugin {
  return plugin;
}

export const STANDARD_THEME_STYLE_CONFIG: Required<PluginThemeStyleConfig> = {
  cardStyle: 'bordered',
  navStyle: 'underline',
  sidebarStyle: 'floating',
  buttonStyle: 'solid',
  density: 'comfortable',
  shadow: 'subtle',
  motion: 'smooth',
};

export const ERLAUBTE_CORE_FONT_PRESETS: Record<CoreFontPresetId, string> = {
  'plus-jakarta-sans': '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
  'dm-sans': '"DM Sans", ui-sans-serif, system-ui, sans-serif',
  manrope: '"Manrope", ui-sans-serif, system-ui, sans-serif',
  outfit: '"Outfit", ui-sans-serif, system-ui, sans-serif',
  'bricolage-grotesque': '"Bricolage Grotesque", ui-sans-serif, system-ui, sans-serif',
  'barlow-condensed': '"Barlow Condensed", ui-sans-serif, system-ui, sans-serif',
  'public-sans': '"Public Sans", ui-sans-serif, system-ui, sans-serif',
  fraunces: '"Fraunces", ui-serif, Georgia, serif',
  lora: '"Lora", ui-serif, Georgia, serif',
  'jetbrains-mono': '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
  'ibm-plex-mono': '"IBM Plex Mono", ui-monospace, SFMono-Regular, monospace',
  'system-sans': 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, sans-serif',
  'system-serif': 'ui-serif, Georgia, Cambria, "Times New Roman", serif',
  'system-mono': 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
};

export const SIDELINE_STANDARD_THEME_TOKENS: Record<SidelineCssToken, string> = {
  '--sl-color-scheme': 'dark',
  '--sl-bg-canvas': '#0B0E11',
  '--sl-bg-topbar': '#0F1318',
  '--sl-bg-surface': '#13171D',
  '--sl-bg-elevated': '#1E2530',
  '--sl-bg-hover': '#192029',
  '--sl-bg-active': '#222B38',
  '--sl-bg-overlay': '#171C24',
  '--sl-border': '#232933',
  '--sl-border-strong': '#36404F',
  '--sl-text-heading': '#FFFFFF',
  '--sl-text-primary': '#E6EDF3',
  '--sl-text-muted': '#8B949E',
  '--sl-text-subtle': '#6E7681',
  '--sl-accent': '#F59E0B',
  '--sl-accent-hover': '#FBBF24',
  '--sl-accent-contrast': '#0B0E11',
  '--sl-accent-soft': '#F59E0B24',
  '--sl-ring-focus': '#F59E0B',
  '--sl-danger': '#DC2626',
  '--sl-danger-text': '#FCA5A5',
  '--sl-success': '#16A34A',
  '--sl-success-text': '#86EFAC',
  '--sl-warning': '#F59E0B',
  '--sl-warning-text': '#FDE68A',
  '--sl-info': '#3B82F6',
  '--sl-info-text': '#93C5FD',
  '--sl-radius-sm': '4px',
  '--sl-radius-md': '6px',
  '--sl-radius-lg': '10px',
  '--sl-border-width': '1px',
  '--sl-accent-bar-height': '2px',
  '--sl-backdrop-blur': '8px',
  '--sl-surface-opacity': '1',
  '--sl-topbar-opacity': '0.95',
  '--sl-font-weight-heading': '600',
  '--sl-letter-spacing-body': '0.01em',
  '--sl-letter-spacing-heading': '-0.015em',
};

export const CORE_STANDARD_THEME_PRESET: PluginThemePreset = {
  id: 'default',
  name: 'SidelineOS Standard (Dark)',
  beschreibung: 'Klares, kontrastreiches Standard-Design mit feinen 1px-Rahmen.',
  schemaVersion: 2,
  colorScheme: 'dark',
  tokens: { ...SIDELINE_STANDARD_THEME_TOKENS },
  style: { ...STANDARD_THEME_STYLE_CONFIG },
  backdrop: { type: 'none' },
  typography: {
    display: 'plus-jakarta-sans',
    sans: 'dm-sans',
    mono: 'jetbrains-mono',
  },
};

export function normalisiereHexFarbe(raw?: string): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toUpperCase();
  const shortMatch = /^#([0-9a-fA-F])([0-9a-fA-F])([0-9a-fA-F])$/.exec(trimmed);
  if (shortMatch) {
    const [, r, g, b] = shortMatch;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return null;
}

export function hexZuRgba(hex: string, alpha: number): string {
  const norm = normalisiereHexFarbe(hex) ?? '#000000';
  const r = Number.parseInt(norm.slice(1, 3), 16);
  const g = Number.parseInt(norm.slice(3, 5), 16);
  const b = Number.parseInt(norm.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${Number(alpha.toFixed(3))})`;
}

export function hexMitAlpha(hex: string, alpha: number): string {
  const norm = normalisiereHexFarbe(hex) ?? '#F59E0B';
  const a = Math.max(0, Math.min(255, Math.round(alpha * 255)))
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();
  return `${norm}${a}`;
}

export function berechneRelativeLuminanz(hex: string): number {
  const norm = normalisiereHexFarbe(hex) ?? '#000000';
  const kanal = (idx: number) => {
    const val = Number.parseInt(norm.slice(idx, idx + 2), 16) / 255;
    return val <= 0.03928 ? val / 12.92 : ((val + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * kanal(1) + 0.7152 * kanal(3) + 0.0722 * kanal(5);
}

export function ermittleKontrastTextFarbe(hex: string): '#0B0E11' | '#FFFFFF' {
  const lum = berechneRelativeLuminanz(hex);
  const kontrastDunkel = (lum + 0.05) / (berechneRelativeLuminanz('#0B0E11') + 0.05);
  const kontrastHell = (1 + 0.05) / (lum + 0.05);
  return kontrastDunkel >= kontrastHell ? '#0B0E11' : '#FFFFFF';
}

export function ermittleHoverAkzentFarbe(hex: string): string {
  const norm = normalisiereHexFarbe(hex) ?? '#F59E0B';
  const r = Number.parseInt(norm.slice(1, 3), 16);
  const g = Number.parseInt(norm.slice(3, 5), 16);
  const b = Number.parseInt(norm.slice(5, 7), 16);
  const mix = (c: number) =>
    Math.min(255, Math.round(c + (255 - c) * 0.16))
      .toString(16)
      .padStart(2, '0');
  return `#${mix(r)}${mix(g)}${mix(b)}`.toUpperCase();
}

export function ermittleTeamAkzentTokens(
  primaerFarbe?: string,
  colorScheme: 'dark' | 'light' = 'dark'
): TeamAkzentTokens | null {
  const hex = normalisiereHexFarbe(primaerFarbe);
  if (!hex) return null;
  return {
    '--sl-accent': hex,
    '--sl-accent-hover': ermittleHoverAkzentFarbe(hex),
    '--sl-accent-contrast': ermittleKontrastTextFarbe(hex),
    '--sl-accent-soft': hexMitAlpha(hex, colorScheme === 'light' ? 0.12 : 0.16),
    '--sl-ring-focus': hex,
  };
}

export function loeseSchattenCss(
  shadow: ThemeShadowPreset,
  colorScheme: 'dark' | 'light',
  borderStrong: string
): string {
  const istHell = colorScheme === 'light';
  switch (shadow) {
    case 'none':
      return 'none';
    case 'hard':
      return `3px 3px 0 0 ${borderStrong}`;
    case 'crisp':
      return istHell
        ? '0 2px 4px rgba(15, 23, 42, 0.08), 0 1px 0 rgba(15, 23, 42, 0.06)'
        : '0 2px 6px rgba(0, 0, 0, 0.45), 0 1px 0 rgba(255, 255, 255, 0.04)';
    case 'soft':
      return istHell
        ? '0 10px 28px -8px rgba(15, 23, 42, 0.10), 0 2px 6px -2px rgba(15, 23, 42, 0.05)'
        : '0 12px 32px -10px rgba(0, 0, 0, 0.55)';
    case 'subtle':
    default:
      return istHell
        ? '0 2px 8px -2px rgba(15, 23, 42, 0.07)'
        : '0 2px 8px -2px rgba(0, 0, 0, 0.35)';
  }
}

export function erzeugeSicheresBackdropCss(
  backdrop: PluginThemeBackdropConfig | undefined,
  tokens: Record<SidelineCssToken, string>
): { image: string; size: string } {
  if (!backdrop || backdrop.type === 'none') {
    return { image: 'none', size: 'auto' };
  }
  const colorA = backdrop.colorA ?? tokens['--sl-accent'];
  const colorB = backdrop.colorB ?? tokens['--sl-border-strong'];
  const opacity = backdrop.opacity ?? (tokens['--sl-color-scheme'] === 'light' ? 0.08 : 0.12);
  const angle = backdrop.angle ?? 135;
  const scale = backdrop.scale ?? 28;

  switch (backdrop.type) {
    case 'radial-glow':
      return {
        image: `radial-gradient(ellipse 75% 45% at 50% -10%, ${hexZuRgba(colorA, opacity)}, transparent 70%)`,
        size: '100% 100%',
      };
    case 'linear-gradient':
      return {
        image: `linear-gradient(${angle}deg, ${hexZuRgba(colorA, opacity)} 0%, ${hexZuRgba(colorB, opacity * 0.45)} 50%, transparent 100%)`,
        size: '100% 100%',
      };
    case 'subtle-grid': {
      const linie = hexZuRgba(colorA, Math.min(opacity, 0.14));
      return {
        image: `linear-gradient(to right, ${linie} 1px, transparent 1px), linear-gradient(to bottom, ${linie} 1px, transparent 1px)`,
        size: `${scale}px ${scale}px`,
      };
    }
    case 'subtle-dots': {
      const punkt = hexZuRgba(colorA, Math.min(opacity, 0.18));
      return {
        image: `radial-gradient(${punkt} 1px, transparent 1px)`,
        size: `${scale}px ${scale}px`,
      };
    }
    default:
      return { image: 'none', size: 'auto' };
  }
}

export function loeseFontStack(
  auswahl: string | undefined,
  fallback: CoreFontPresetId
): string {
  if (!auswahl) return ERLAUBTE_CORE_FONT_PRESETS[fallback];
  const key = auswahl.toLowerCase() as CoreFontPresetId;
  return ERLAUBTE_CORE_FONT_PRESETS[key] ?? ERLAUBTE_CORE_FONT_PRESETS[fallback];
}
