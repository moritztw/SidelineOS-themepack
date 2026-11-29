import { useEffect, useMemo, useState } from 'react';
import type { PluginThemePreset } from '@sidelineos/plugin-sdk';
import { Palette } from 'lucide-react';
import {
  CORE_STANDARD_THEME_PRESET,
  SIDELINE_STANDARD_THEME_TOKENS,
  berechneRelativeLuminanz,
  ermittleTeamAkzentTokens,
} from './dev/sdkShim.ts';
import themePlugin from './client.tsx';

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

function ladeLokalePresets(): PluginThemePreset[] {
  const liste = Object.entries(themeModule)
    .filter(([pfad]) => !pfad.split('/').pop()?.startsWith('_'))
    .map(([, preset]) => preset);

  return liste.sort((a, b) => {
    const rangA = a.colorScheme === 'light' ? 0 : 1;
    const rangB = b.colorScheme === 'light' ? 0 : 1;
    if (rangA !== rangB) return rangA - rangB;
    return a.id.localeCompare(b.id, 'en');
  });
}

function kontrastVerhaeltnis(hexA: string, hexB: string): string {
  const l1 = berechneRelativeLuminanz(hexA);
  const l2 = berechneRelativeLuminanz(hexB);
  const ratio = (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  return `${ratio.toFixed(2)}:1`;
}

export default function App() {
  const presets = useMemo(() => ladeLokalePresets(), []);
  const [selectedId, setSelectedId] = useState<string>(presets[0]?.id ?? 'default');
  const [teamAccent, setTeamAccent] = useState<string>('#2563EB');

  const activePreset: PluginThemePreset =
    presets.find((p) => p.id === selectedId) ?? CORE_STANDARD_THEME_PRESET;

  const mergedTokens = useMemo(() => {
    const tokens: Record<string, string> = {
      ...SIDELINE_STANDARD_THEME_TOKENS,
      ...activePreset.tokens,
    };

    if (!activePreset.overrideTeamAccent && selectedId !== 'default') {
      const teamTokens = ermittleTeamAkzentTokens(teamAccent);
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
    for (const [token, value] of Object.entries(mergedTokens)) {
      root.style.setProperty(token, value);
    }
  }, [activePreset, mergedTokens]);

  return (
    <div className="min-h-screen bg-sl-canvas text-sl-primary">
      <header className="sticky top-0 z-20 border-b border-sl-border bg-sl-topbar px-6 py-3">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <span className="font-display text-base font-bold text-sl-heading">
              Sideline<span className="text-sl-accent">OS</span>
            </span>
            <span className="text-sl-border-strong">/</span>
            <span className="text-xs font-medium text-sl-muted">
              ThemePack Studio · SDK v{themePlugin.manifest.sdkVersion}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-xs text-sl-muted">
              <span>Theme</span>
              <select
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
                className="rounded border border-sl-border bg-sl-surface px-2.5 py-1 text-xs font-medium text-sl-heading focus:border-sl-accent focus:outline-none"
              >
                <option value="default">SidelineOS Standard (Dark)</option>
                {presets.map((preset) => (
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
                className="rounded border border-sl-border bg-sl-surface px-2.5 py-1 text-xs font-medium text-sl-heading focus:border-sl-accent focus:outline-none"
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
        <section className="space-y-4 rounded-lg border border-sl-border bg-sl-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-base font-semibold text-sl-heading">{activePreset.name}</h1>
              <p className="text-xs text-sl-muted">
                {activePreset.beschreibung ?? 'Core Standard-Erscheinungsbild'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="rounded-md border border-sl-border bg-sl-elevated px-3 py-1.5 text-xs font-medium text-sl-primary transition-colors hover:border-sl-border-strong"
              >
                Sekundär
              </button>
              <button
                type="button"
                className="rounded-md bg-sl-accent px-3.5 py-1.5 text-xs font-semibold text-sl-accent-contrast transition-colors hover:bg-sl-accent-hover"
              >
                Primär-Aktion
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-sl-border pt-3 text-xs sm:grid-cols-4">
            <div className="rounded border border-sl-border bg-sl-canvas px-3 py-2">
              <div className="text-sl-subtle">Heading / Surface</div>
              <div className="font-mono font-semibold text-sl-heading">
                {kontrastVerhaeltnis(
                  mergedTokens['--sl-text-heading'],
                  mergedTokens['--sl-bg-surface']
                )}
              </div>
            </div>
            <div className="rounded border border-sl-border bg-sl-canvas px-3 py-2">
              <div className="text-sl-subtle">Muted / Canvas</div>
              <div className="font-mono font-semibold text-sl-primary">
                {kontrastVerhaeltnis(
                  mergedTokens['--sl-text-muted'],
                  mergedTokens['--sl-bg-canvas']
                )}
              </div>
            </div>
            <div className="rounded border border-sl-border bg-sl-canvas px-3 py-2">
              <div className="text-sl-subtle">Accent Button</div>
              <div className="font-mono font-semibold text-sl-primary">
                {kontrastVerhaeltnis(
                  mergedTokens['--sl-accent-contrast'],
                  mergedTokens['--sl-accent']
                )}
              </div>
            </div>
            <div className="rounded border border-sl-border bg-sl-canvas px-3 py-2">
              <div className="text-sl-subtle">Status-Kontrast</div>
              <div className="flex items-center gap-2 font-medium">
                <span className="text-sl-success-text">OK</span>
                <span className="text-sl-warning-text">Warn</span>
                <span className="text-sl-danger-text">Err</span>
              </div>
            </div>
          </div>
        </section>

        <section className="space-y-4 rounded-lg border border-sl-border bg-sl-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sl-border pb-3">
            <div className="flex items-center gap-2">
              <Palette className="h-4 w-4 text-sl-accent" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-sl-heading">
                  Lokale Vorschau ({presets.length} Dateien in themes/*.json)
                </h2>
                <p className="text-xs text-sl-muted">
                  Klicke auf eine Karte, um das Theme live zu testen. Im Core läuft das Plugin rein
                  headless über plugin.json.
                </p>
              </div>
            </div>
            <span className="font-mono text-[11px] text-sl-subtle">
              v{themePlugin.manifest.version} · headless
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {presets.map((preset) => {
              const canvas = preset.tokens['--sl-bg-canvas'] ?? '#0B0E11';
              const topbar = preset.tokens['--sl-bg-topbar'] ?? '#0F1318';
              const surface = preset.tokens['--sl-bg-surface'] ?? '#13171D';
              const border = preset.tokens['--sl-border'] ?? '#232933';
              const heading = preset.tokens['--sl-text-heading'] ?? '#FFFFFF';
              const muted = preset.tokens['--sl-text-muted'] ?? '#8B949E';
              const accent = preset.tokens['--sl-accent'] ?? '#F59E0B';
              const accentContrast = preset.tokens['--sl-accent-contrast'] ?? '#0B0E11';
              const istAktiv = selectedId === preset.id;

              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => setSelectedId(preset.id)}
                  className={`flex flex-col justify-between gap-3 rounded-lg border p-4 text-left transition-colors ${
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
                    <div className="font-mono text-[10px] text-sl-subtle">
                      themes/{preset.id}.json
                    </div>
                  </div>

                  <div
                    className="w-full overflow-hidden rounded-md border"
                    style={{ backgroundColor: canvas, borderColor: border }}
                  >
                    <div
                      className="flex items-center justify-between border-b px-2.5 py-1.5"
                      style={{ backgroundColor: topbar, borderColor: border }}
                    >
                      <span className="text-[11px] font-semibold" style={{ color: heading }}>
                        SidelineOS
                      </span>
                      <span
                        className="rounded px-1.5 py-0.5 text-[9px] font-semibold"
                        style={{ backgroundColor: accent, color: accentContrast }}
                      >
                        Öffnen
                      </span>
                    </div>
                    <div className="p-2">
                      <div
                        className="rounded border px-2 py-1.5"
                        style={{ backgroundColor: surface, borderColor: border }}
                      >
                        <div className="text-[11px] font-medium" style={{ color: heading }}>
                          Taktik-Übersicht
                        </div>
                        <div className="text-[10px]" style={{ color: muted }}>
                          Playbook &amp; Film Room
                        </div>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
