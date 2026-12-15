import { useEffect, useMemo, useState } from 'react';
import type {
  PluginSettingsPanelProps,
  PluginThemePreset,
  SidelineCssToken,
} from '@sidelineos/plugin-sdk';
import { Globe, Palette } from 'lucide-react';
import {
  CORE_STANDARD_THEME_PRESET,
  SIDELINE_STANDARD_THEME_TOKENS,
  STANDARD_THEME_STYLE_CONFIG,
  berechneRelativeLuminanz,
  ermittleTeamAkzentTokens,
  erzeugeSicheresBackdropCss,
  hexZuRgba,
  loeseFontStack,
  loeseSchattenCss,
} from './dev/sdkShim.ts';
import themePlugin from './client.tsx';
import type { ThemeKatalogQuelleDto, VerwaltetesThemeDto } from './client/themeCatalogApi.ts';

const PREVIEW_TEAM_COLORS = [
  { label: 'Core Amber (#F59E0B)', hex: '#F59E0B' },
  { label: 'Team Blue (#2563EB)', hex: '#2563EB' },
  { label: 'Turf Green (#16A34A)', hex: '#16A34A' },
  { label: 'Crimson (#DC2626)', hex: '#DC2626' },
];

/** Lädt alle `themes/<id>.json` live für die lokale Entwicklung (Dateien mit `_` werden ignoriert). */
const themeModule = import.meta.glob<PluginThemePreset>('../themes/*.json', {
  eager: true,
  import: 'default',
});

/** Lädt optionale Beispiel-Katalog-Themes aus `catalog-repo/themes/*.json` für die lokale Sysadmin-Vorschau. */
const catalogThemeModule = import.meta.glob<PluginThemePreset>('../catalog-repo/themes/*.json', {
  eager: true,
  import: 'default',
});

function sortierePresets(liste: PluginThemePreset[]): PluginThemePreset[] {
  return [...liste].sort((a, b) => {
    const rangA = a.colorScheme === 'light' ? 0 : 1;
    const rangB = b.colorScheme === 'light' ? 0 : 1;
    if (rangA !== rangB) return rangA - rangB;
    return a.id.localeCompare(b.id, 'en');
  });
}

function ladeLokalePresets(): PluginThemePreset[] {
  const liste = Object.entries(themeModule)
    .filter(([pfad]) => !pfad.split('/').pop()?.startsWith('_'))
    .map(([, preset]) => preset);
  return sortierePresets(liste);
}

function ladeKatalogBeispielPresets(): PluginThemePreset[] {
  const liste = Object.entries(catalogThemeModule)
    .filter(([pfad]) => !pfad.split('/').pop()?.startsWith('_'))
    .map(([, preset]) => preset);
  return sortierePresets(liste);
}

function kontrastVerhaeltnis(hexA: string, hexB: string): string {
  const l1 = berechneRelativeLuminanz(hexA);
  const l2 = berechneRelativeLuminanz(hexB);
  const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  return `${ratio.toFixed(2)}:1`;
}

function erstelleLokaleMockApi(
  eingebettet: PluginThemePreset[],
  katalogBeispiele: PluginThemePreset[]
): PluginSettingsPanelProps['apiFetch'] {
  let quellen: ThemeKatalogQuelleDto[] = [
    {
      id: 'official',
      label: 'Offizieller SidelineOS Theme-Katalog',
      url: 'https://raw.githubusercontent.com/moritztw/SidelineOS-theme-catalog/main/catalog-repo/catalog.json',
      kind: 'official',
      enabled: true,
      cacheTtlMinutes: 60,
      etag: '"demo-etag-v1"',
      lastFetchedAt: new Date().toISOString(),
      lastError: null,
      themeCount: katalogBeispiele.length,
      syncedThemeCount: katalogBeispiele.length,
      createdAt: new Date().toISOString(),
    },
  ];

  let katalogThemes: VerwaltetesThemeDto[] = katalogBeispiele.map((preset) => ({
    id: preset.id,
    sourceId: 'official',
    sourceLabel: 'Offizieller SidelineOS Theme-Katalog',
    origin: 'catalog',
    version: '1.0.0',
    sha256: 'preview',
    enabled: true,
    syncedAt: new Date().toISOString(),
    preset,
  }));

  const jsonResponse = (data: unknown, status = 200) =>
    new Response(JSON.stringify(data), {
      status,
      headers: { 'content-type': 'application/json' },
    });

  return async (path: string, init?: RequestInit) => {
    const method = (init?.method ?? 'GET').toUpperCase();
    const body = typeof init?.body === 'string' && init.body ? JSON.parse(init.body) : {};

    if (method === 'GET' && path === '/catalog-sources') {
      return jsonResponse({ sources: quellen });
    }
    if (method === 'POST' && path === '/catalog-sources') {
      const neu: ThemeKatalogQuelleDto = {
        id: `custom-${Date.now().toString(36)}`,
        label: String(body.label ?? 'Eigener Katalog'),
        url: String(body.url ?? ''),
        kind: 'custom',
        enabled: true,
        cacheTtlMinutes: Number(body.cacheTtlMinutes ?? 60),
        etag: null,
        lastFetchedAt: null,
        lastError: null,
        themeCount: 0,
        syncedThemeCount: 0,
        createdAt: new Date().toISOString(),
      };
      quellen = [...quellen, neu];
      return jsonResponse({ source: neu }, 201);
    }
    if (method === 'POST' && path === '/catalog-sources/sync-all') {
      quellen = quellen.map((q) => ({ ...q, lastFetchedAt: new Date().toISOString() }));
      return jsonResponse({
        results: quellen.map((q) => ({
          sourceId: q.id,
          ok: true,
          notModified: true,
          downloadedCount: 0,
          skippedCount: q.syncedThemeCount,
        })),
      });
    }
    const syncMatch = /^\/catalog-sources\/([^/]+)\/sync$/.exec(path);
    if (method === 'POST' && syncMatch) {
      const id = decodeURIComponent(syncMatch[1]);
      quellen = quellen.map((q) => (q.id === id ? { ...q, lastFetchedAt: new Date().toISOString() } : q));
      return jsonResponse({
        sourceId: id,
        notModified: true,
        downloadedCount: 0,
        skippedCount: katalogThemes.filter((t) => t.sourceId === id).length,
        removedCount: 0,
        warnings: [],
      });
    }
    const sourceMatch = /^\/catalog-sources\/([^/]+)$/.exec(path);
    if (sourceMatch) {
      const id = decodeURIComponent(sourceMatch[1]);
      if (method === 'PATCH') {
        quellen = quellen.map((q) =>
          q.id === id ? { ...q, enabled: typeof body.enabled === 'boolean' ? body.enabled : q.enabled } : q
        );
        const aktualisiert = quellen.find((q) => q.id === id);
        return jsonResponse({ source: aktualisiert });
      }
      if (method === 'DELETE') {
        quellen = quellen.filter((q) => q.id !== id);
        katalogThemes = katalogThemes.filter((t) => t.sourceId !== id);
        return jsonResponse({ deleted: true });
      }
    }
    if (method === 'GET' && path === '/themes') {
      const bundledList: VerwaltetesThemeDto[] = eingebettet.map((preset) => ({
        id: preset.id,
        sourceId: 'bundled',
        sourceLabel: 'Eingebettet (Offline-Fallback)',
        origin: 'bundled',
        version: themePlugin.manifest.version,
        sha256: null,
        enabled: true,
        syncedAt: null,
        preset,
      }));
      return jsonResponse({ themes: [...bundledList, ...katalogThemes] });
    }
    const themeToggleMatch = /^\/themes\/([^/]+)\/([^/]+)$/.exec(path);
    if (method === 'PATCH' && themeToggleMatch) {
      const sourceId = decodeURIComponent(themeToggleMatch[1]);
      const themeId = decodeURIComponent(themeToggleMatch[2]);
      katalogThemes = katalogThemes.map((t) =>
        t.sourceId === sourceId && t.id === themeId
          ? { ...t, enabled: Boolean(body.enabled) }
          : t
      );
      return jsonResponse({ updated: true, enabled: Boolean(body.enabled) });
    }

    return jsonResponse({ error: `Unbekannte Mock-Route: ${method} ${path}` }, 404);
  };
}

export default function App() {
  const presets = useMemo(() => ladeLokalePresets(), []);
  const katalogBeispiele = useMemo(() => ladeKatalogBeispielPresets(), []);
  const alleVorschauPresets = useMemo(
    () => sortierePresets([...presets, ...katalogBeispiele]),
    [presets, katalogBeispiele]
  );

  const [ansicht, setAnsicht] = useState<'studio' | 'sysadmin'>('studio');
  const [selectedId, setSelectedId] = useState<string>(presets[0]?.id ?? 'default');
  const [teamAccent, setTeamAccent] = useState<string>('#2563EB');

  const mockApiFetch = useMemo(
    () => erstelleLokaleMockApi(presets, katalogBeispiele),
    [presets, katalogBeispiele]
  );

  const activePreset: PluginThemePreset =
    alleVorschauPresets.find((p) => p.id === selectedId) ?? CORE_STANDARD_THEME_PRESET;

  const activeStyle = useMemo(
    () => ({ ...STANDARD_THEME_STYLE_CONFIG, ...activePreset.style }),
    [activePreset]
  );

  const mergedTokens = useMemo(() => {
    const tokens: Record<SidelineCssToken, string> = {
      ...SIDELINE_STANDARD_THEME_TOKENS,
      ...activePreset.tokens,
      '--sl-color-scheme': activePreset.colorScheme,
    };

    if (!activePreset.overrideTeamAccent && selectedId !== 'default') {
      const teamTokens = ermittleTeamAkzentTokens(teamAccent, activePreset.colorScheme);
      if (teamTokens) {
        Object.assign(tokens, teamTokens);
      }
    }

    return tokens;
  }, [activePreset, selectedId, teamAccent]);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.remove('dark', 'light');
    root.classList.add(activePreset.colorScheme);
    root.dataset.slCard = activeStyle.cardStyle;
    root.dataset.slNav = activeStyle.navStyle;
    root.dataset.slButton = activeStyle.buttonStyle;
    root.dataset.slDensity = activeStyle.density;

    for (const [token, value] of Object.entries(mergedTokens)) {
      root.style.setProperty(token, value);
    }

    const surfaceOpacity = Number(mergedTokens['--sl-surface-opacity']) || 1;
    const topbarOpacity = Number(mergedTokens['--sl-topbar-opacity']) || 0.95;
    const backdropCss = erzeugeSicheresBackdropCss(activePreset.backdrop, mergedTokens);

    root.style.setProperty(
      '--sl-bg-surface-rendered',
      activeStyle.cardStyle === 'glass'
        ? hexZuRgba(mergedTokens['--sl-bg-surface'], surfaceOpacity)
        : mergedTokens['--sl-bg-surface']
    );
    root.style.setProperty(
      '--sl-bg-topbar-rendered',
      hexZuRgba(mergedTokens['--sl-bg-topbar'], topbarOpacity)
    );
    root.style.setProperty(
      '--sl-shadow-surface',
      loeseSchattenCss(activeStyle.shadow, activePreset.colorScheme, mergedTokens['--sl-border-strong'])
    );
    root.style.setProperty('--sl-canvas-bg-image', backdropCss.image);
    root.style.setProperty('--sl-canvas-bg-size', backdropCss.size);
    root.style.setProperty(
      '--sl-font-display',
      loeseFontStack(activePreset.typography?.display, 'plus-jakarta-sans')
    );
    root.style.setProperty(
      '--sl-font-sans',
      loeseFontStack(activePreset.typography?.sans, 'dm-sans')
    );
    root.style.setProperty(
      '--sl-font-mono',
      loeseFontStack(activePreset.typography?.mono, 'jetbrains-mono')
    );
  }, [activePreset, activeStyle, mergedTokens]);

  const primaryBtnStyle =
    activeStyle.buttonStyle === 'soft'
      ? {
          backgroundColor: mergedTokens['--sl-accent-soft'],
          color: mergedTokens['--sl-text-heading'],
          border: `${mergedTokens['--sl-border-width']} solid ${mergedTokens['--sl-accent']}`,
          borderRadius: mergedTokens['--sl-radius-md'],
        }
      : activeStyle.buttonStyle === 'outline'
        ? {
            backgroundColor: 'transparent',
            color: mergedTokens['--sl-text-heading'],
            border: `${mergedTokens['--sl-border-width']} solid ${mergedTokens['--sl-accent']}`,
            borderRadius: mergedTokens['--sl-radius-md'],
          }
        : {
            backgroundColor: mergedTokens['--sl-accent'],
            color: mergedTokens['--sl-accent-contrast'],
            borderRadius: mergedTokens['--sl-radius-md'],
          };

  const SettingsPanel = themePlugin.SettingsPanel;

  return (
    <div className="min-h-screen text-sl-primary">
      <header className="sl-topbar sticky top-0 z-20 px-6 py-3">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="font-display text-base font-bold text-sl-heading">
                Sideline<span className="text-sl-accent">OS</span>
              </span>
              <span className="text-sl-border-strong">/</span>
              <span className="text-xs font-medium text-sl-muted">
                ThemePack v{themePlugin.manifest.version}
              </span>
            </div>

            <nav className="inline-flex rounded-lg border border-sl-border bg-sl-canvas p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setAnsicht('studio')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors ${
                  ansicht === 'studio'
                    ? 'bg-sl-surface text-sl-heading'
                    : 'text-sl-muted hover:text-sl-primary'
                }`}
              >
                <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                Theme Studio
              </button>
              <button
                type="button"
                onClick={() => setAnsicht('sysadmin')}
                className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-medium transition-colors ${
                  ansicht === 'sysadmin'
                    ? 'bg-sl-surface text-sl-heading'
                    : 'text-sl-muted hover:text-sl-primary'
                }`}
              >
                <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                Sysadmin Katalog
              </button>
            </nav>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-sl-muted">
              <span>Theme</span>
              <select
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                style={{ borderRadius: mergedTokens['--sl-radius-md'] }}
                className="border border-sl-border bg-sl-surface px-2.5 py-1 text-xs font-medium text-sl-heading focus:border-sl-accent focus:outline-none"
              >
                <option value="default">SidelineOS Standard (Dark)</option>
                {alleVorschauPresets.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-2 text-xs text-sl-muted">
              <span>Team-Akzent</span>
              <select
                value={teamAccent}
                onChange={(e) => setTeamAccent(e.target.value)}
                style={{ borderRadius: mergedTokens['--sl-radius-md'] }}
                className="border border-sl-border bg-sl-surface px-2.5 py-1 text-xs font-medium text-sl-heading focus:border-sl-accent focus:outline-none"
              >
                {PREVIEW_TEAM_COLORS.map((c) => (
                  <option key={c.hex} value={c.hex}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 px-6 py-6">
        {ansicht === 'sysadmin' && SettingsPanel ? (
          <SettingsPanel
            panelId="theme-catalog"
            target="system"
            space={null}
            user={{
              uuid: 'dev-admin',
              benutzername: 'sysadmin',
              vollerName: 'System-Admin (Dev)',
              email: 'admin@localhost',
              istSysadmin: true,
              preferredLocale: 'de',
              metadata: {},
              erstelltAm: '2026-12-01T00:00:00.000Z',
            }}
            locale="de"
            apiFetch={mockApiFetch}
            onContextRefresh={async () => undefined}
          />
        ) : (
          <>
            <section className="sl-card space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="text-base text-sl-heading">{activePreset.name}</h1>
                  <p className="text-xs text-sl-muted">
                    {activePreset.beschreibung ?? 'Core Standard-Erscheinungsbild'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    style={{ borderRadius: mergedTokens['--sl-radius-md'] }}
                    className="border border-sl-border bg-sl-elevated px-3 py-1.5 text-xs font-medium text-sl-primary transition-colors hover:border-sl-border-strong"
                  >
                    Sekundär
                  </button>
                  <button
                    type="button"
                    style={primaryBtnStyle}
                    className="px-3.5 py-1.5 text-xs font-semibold transition-colors"
                  >
                    Primär-Aktion
                  </button>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 border-t border-sl-border pt-3 font-mono text-[11px] text-sl-muted">
                <span className="rounded border border-sl-border bg-sl-canvas px-2 py-0.5">
                  card:{activeStyle.cardStyle}
                </span>
                <span className="rounded border border-sl-border bg-sl-canvas px-2 py-0.5">
                  shadow:{activeStyle.shadow}
                </span>
                <span className="rounded border border-sl-border bg-sl-canvas px-2 py-0.5">
                  nav:{activeStyle.navStyle}
                </span>
                <span className="rounded border border-sl-border bg-sl-canvas px-2 py-0.5">
                  btn:{activeStyle.buttonStyle}
                </span>
                <span className="rounded border border-sl-border bg-sl-canvas px-2 py-0.5">
                  density:{activeStyle.density}
                </span>
                <span className="rounded border border-sl-border bg-sl-canvas px-2 py-0.5">
                  backdrop:{activePreset.backdrop?.type ?? 'none'}
                </span>
                <span className="rounded border border-sl-border bg-sl-canvas px-2 py-0.5">
                  display:{activePreset.typography?.display ?? 'plus-jakarta-sans'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 border-t border-sl-border pt-3 text-xs sm:grid-cols-4">
                <div
                  style={{ borderRadius: mergedTokens['--sl-radius-md'] }}
                  className="border border-sl-border bg-sl-canvas px-3 py-2"
                >
                  <div className="text-sl-subtle">Heading / Surface</div>
                  <div className="font-mono font-semibold text-sl-heading">
                    {kontrastVerhaeltnis(
                      mergedTokens['--sl-text-heading'],
                      mergedTokens['--sl-bg-surface']
                    )}
                  </div>
                </div>
                <div
                  style={{ borderRadius: mergedTokens['--sl-radius-md'] }}
                  className="border border-sl-border bg-sl-canvas px-3 py-2"
                >
                  <div className="text-sl-subtle">Muted / Canvas</div>
                  <div className="font-mono font-semibold text-sl-primary">
                    {kontrastVerhaeltnis(
                      mergedTokens['--sl-text-muted'],
                      mergedTokens['--sl-bg-canvas']
                    )}
                  </div>
                </div>
                <div
                  style={{ borderRadius: mergedTokens['--sl-radius-md'] }}
                  className="border border-sl-border bg-sl-canvas px-3 py-2"
                >
                  <div className="text-sl-subtle">Accent Button</div>
                  <div className="font-mono font-semibold text-sl-primary">
                    {kontrastVerhaeltnis(
                      mergedTokens['--sl-accent-contrast'],
                      mergedTokens['--sl-accent']
                    )}
                  </div>
                </div>
                <div
                  style={{ borderRadius: mergedTokens['--sl-radius-md'] }}
                  className="border border-sl-border bg-sl-canvas px-3 py-2"
                >
                  <div className="text-sl-subtle">Status-Kontrast</div>
                  <div className="flex items-center gap-2 font-medium">
                    <span className="text-sl-success-text">OK</span>
                    <span className="text-sl-info-text">Info</span>
                    <span className="text-sl-warning-text">Warn</span>
                    <span className="text-sl-danger-text">Err</span>
                  </div>
                </div>
              </div>
            </section>

            <section className="sl-card space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sl-border pb-3">
                <div className="flex items-center gap-2">
                  <Palette className="h-4 w-4 text-sl-accent" aria-hidden="true" />
                  <div>
                    <h2 className="text-sm text-sl-heading">
                      Lokale Vorschau ({presets.length} Eingebettet · {katalogBeispiele.length} Katalog)
                    </h2>
                    <p className="text-xs text-sl-muted">
                      Klicke auf eine Karte, um Farben, Radien, Schatten, Backdrop und Typografie
                      live zu prüfen.
                    </p>
                  </div>
                </div>
                <span className="font-mono text-[11px] text-sl-subtle">
                  v{themePlugin.manifest.version} · SDK v{themePlugin.manifest.sdkVersion} · headless + system-panel
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {alleVorschauPresets.map((preset) => {
                  const canvas = preset.tokens['--sl-bg-canvas'] ?? '#0B0E11';
                  const topbar = preset.tokens['--sl-bg-topbar'] ?? '#0F1318';
                  const surface = preset.tokens['--sl-bg-surface'] ?? '#13171D';
                  const border = preset.tokens['--sl-border'] ?? '#232933';
                  const borderStrong = preset.tokens['--sl-border-strong'] ?? border;
                  const heading = preset.tokens['--sl-text-heading'] ?? '#FFFFFF';
                  const muted = preset.tokens['--sl-text-muted'] ?? '#8B949E';
                  const accent = preset.tokens['--sl-accent'] ?? '#F59E0B';
                  const accentContrast = preset.tokens['--sl-accent-contrast'] ?? '#0B0E11';
                  const radiusMd = preset.tokens['--sl-radius-md'] ?? '6px';
                  const borderWidth = preset.tokens['--sl-border-width'] ?? '1px';
                  const cardStyle = preset.style?.cardStyle ?? 'bordered';
                  const istAktiv = selectedId === preset.id;
                  const istKatalog = katalogBeispiele.some((k) => k.id === preset.id);

                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => setSelectedId(preset.id)}
                      style={{ borderRadius: mergedTokens['--sl-radius-md'] }}
                      className={`flex flex-col justify-between gap-3 border p-4 text-left transition-colors ${
                        istAktiv
                          ? 'border-sl-accent bg-sl-canvas'
                          : 'border-sl-border bg-sl-canvas hover:border-sl-border-strong'
                      }`}
                    >
                      <div className="w-full space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-sl-heading">{preset.name}</span>
                          <span className="rounded border border-sl-border bg-sl-surface px-2 py-0.5 font-mono text-[10px] text-sl-muted">
                            {preset.colorScheme === 'light' ? 'Hell' : 'Dunkel'}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2 font-mono text-[10px] text-sl-subtle">
                          <span>{istKatalog ? `catalog-repo/themes/${preset.id}.json` : `themes/${preset.id}.json`}</span>
                          <span>{cardStyle}</span>
                        </div>
                      </div>

                      <div
                        className="w-full overflow-hidden"
                        style={{
                          backgroundColor: canvas,
                          border: `${borderWidth} solid ${border}`,
                          borderRadius: radiusMd,
                          boxShadow:
                            cardStyle === 'brutalist' ? `3px 3px 0 0 ${borderStrong}` : undefined,
                        }}
                      >
                        <div
                          className="flex items-center justify-between px-2.5 py-1.5"
                          style={{
                            backgroundColor: topbar,
                            borderBottom: `${borderWidth} solid ${border}`,
                          }}
                        >
                          <span className="text-[11px] font-semibold" style={{ color: heading }}>
                            SidelineOS
                          </span>
                          <span
                            className="px-1.5 py-0.5 text-[9px] font-semibold"
                            style={{
                              backgroundColor: accent,
                              color: accentContrast,
                              borderRadius: preset.tokens['--sl-radius-sm'] ?? '4px',
                            }}
                          >
                            Öffnen
                          </span>
                        </div>
                        <div className="p-2">
                          <div
                            className="px-2 py-1.5"
                            style={{
                              backgroundColor: surface,
                              border: `${borderWidth} solid ${border}`,
                              borderRadius: preset.tokens['--sl-radius-sm'] ?? '4px',
                            }}
                          >
                            <div className="text-[11px] font-medium" style={{ color: heading }}>
                              Taktik-Übersicht
                            </div>
                            <div className="text-[10px]" style={{ color: muted }}>
                              {preset.typography?.display ?? 'plus-jakarta-sans'} ·{' '}
                              {preset.backdrop?.type ?? 'none'}
                            </div>
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
