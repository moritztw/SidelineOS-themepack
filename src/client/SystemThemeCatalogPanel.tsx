import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import type { PluginSettingsPanelProps } from '@sidelineos/plugin-sdk';
import {
  AlertCircle,
  CheckCircle2,
  Globe,
  Palette,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import {
  aktualisiereKatalogQuelleApi,
  erstelleKatalogQuelleApi,
  ladeKatalogQuellenApi,
  ladeVerwalteteThemesApi,
  loescheKatalogQuelleApi,
  schalteKatalogThemeApi,
  synchronisiereAlleQuellenApi,
  synchronisiereQuelleApi,
  type ThemeKatalogQuelleDto,
  type VerwaltetesThemeDto,
} from './themeCatalogApi.ts';

function formatDatum(iso: string | null, locale: string): string {
  if (!iso) return locale === 'en' ? 'Never synced' : 'Noch nie synchronisiert';
  try {
    return new Date(iso).toLocaleString(locale === 'en' ? 'en-US' : 'de-DE', {
      dateStyle: 'short',
      timeStyle: 'short',
    });
  } catch {
    return iso;
  }
}

export function SystemThemeCatalogPanel({
  apiFetch,
  locale,
  onContextRefresh,
}: PluginSettingsPanelProps) {
  const en = locale === 'en';
  const [quellen, setQuellen] = useState<ThemeKatalogQuelleDto[]>([]);
  const [themes, setThemes] = useState<VerwaltetesThemeDto[]>([]);
  const [laedt, setLaedt] = useState(true);
  const [beschaeftigt, setBeschaeftigt] = useState(false);
  const [meldung, setMeldung] = useState<{ typ: 'ok' | 'fehler'; text: string } | null>(null);

  const [formularOffen, setFormularOffen] = useState(false);
  const [neuesLabel, setNeuesLabel] = useState('');
  const [neueUrl, setNeueUrl] = useState('');
  const [neuesTtl, setNeuesTtl] = useState('60');
  const [loeschBestaetigungId, setLoeschBestaetigungId] = useState<string | null>(null);

  const [suchbegriff, setSuchbegriff] = useState('');
  const [schemaFilter, setSchemaFilter] = useState<'all' | 'light' | 'dark'>('all');

  const ladeDaten = useCallback(async () => {
    setLaedt(true);
    try {
      const [srcListe, themeListe] = await Promise.all([
        ladeKatalogQuellenApi(apiFetch),
        ladeVerwalteteThemesApi(apiFetch),
      ]);
      setQuellen(srcListe);
      setThemes(themeListe);
    } catch (err) {
      setMeldung({
        typ: 'fehler',
        text: err instanceof Error ? err.message : 'Theme-Katalog konnte nicht geladen werden.',
      });
    } finally {
      setLaedt(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    void ladeDaten();
  }, [ladeDaten]);

  const handleAlleSynchronisieren = async () => {
    setBeschaeftigt(true);
    setMeldung(null);
    try {
      const ergebnis = await synchronisiereAlleQuellenApi(apiFetch);
      await ladeDaten();
      await onContextRefresh().catch(() => undefined);
      const fehler = ergebnis.results.filter((r) => !r.ok);
      const neuGeladen = ergebnis.results.reduce((acc, r) => acc + (r.downloadedCount ?? 0), 0);
      if (fehler.length > 0) {
        setMeldung({
          typ: 'fehler',
          text: en
            ? `Sync finished with ${fehler.length} error(s): ${fehler[0].error ?? ''}`
            : `Synchronisation mit ${fehler.length} Fehler(n): ${fehler[0].error ?? ''}`,
        });
      } else {
        setMeldung({
          typ: 'ok',
          text: en
            ? `Catalogs synced (${neuGeladen} new/updated theme(s)).`
            : `Kataloge synchronisiert (${neuGeladen} neue/aktualisierte Themes).`,
        });
      }
    } catch (err) {
      setMeldung({
        typ: 'fehler',
        text: err instanceof Error ? err.message : 'Synchronisation fehlgeschlagen.',
      });
    } finally {
      setBeschaeftigt(false);
    }
  };

  const handleQuelleSynchronisieren = async (sourceId: string) => {
    setBeschaeftigt(true);
    setMeldung(null);
    try {
      const ergebnis = await synchronisiereQuelleApi(apiFetch, sourceId);
      await ladeDaten();
      await onContextRefresh().catch(() => undefined);
      if (ergebnis.warnings.length > 0) {
        setMeldung({
          typ: 'fehler',
          text: en
            ? `Synced with ${ergebnis.warnings.length} rejected theme(s): ${ergebnis.warnings[0]}`
            : `Synchronisiert mit ${ergebnis.warnings.length} abgelehnten Theme(s): ${ergebnis.warnings[0]}`,
        });
      } else if (ergebnis.notModified) {
        setMeldung({
          typ: 'ok',
          text: en
            ? 'Catalog unchanged (HTTP 304 Not Modified).'
            : 'Katalog ist unverändert (HTTP 304 Not Modified).',
        });
      } else {
        setMeldung({
          typ: 'ok',
          text: en
            ? `Synced: ${ergebnis.downloadedCount} downloaded, ${ergebnis.skippedCount} cached.`
            : `Synchronisiert: ${ergebnis.downloadedCount} geladen, ${ergebnis.skippedCount} unverändert im Cache.`,
        });
      }
    } catch (err) {
      await ladeDaten();
      setMeldung({
        typ: 'fehler',
        text: err instanceof Error ? err.message : 'Synchronisation fehlgeschlagen.',
      });
    } finally {
      setBeschaeftigt(false);
    }
  };

  const handleQuelleErstellen = async (event: FormEvent) => {
    event.preventDefault();
    setBeschaeftigt(true);
    setMeldung(null);
    try {
      const erstellt = await erstelleKatalogQuelleApi(apiFetch, {
        label: neuesLabel.trim(),
        url: neueUrl.trim(),
        cacheTtlMinutes: Number.parseInt(neuesTtl, 10) || 60,
      });
      setQuellen((prev) => [...prev, erstellt]);
      setNeuesLabel('');
      setNeueUrl('');
      setNeuesTtl('60');
      setFormularOffen(false);
      setMeldung({
        typ: 'ok',
        text: en
          ? `Catalog source "${erstellt.label}" added.`
          : `Katalog-Quelle „${erstellt.label}“ hinzugefügt.`,
      });
    } catch (err) {
      setMeldung({
        typ: 'fehler',
        text: err instanceof Error ? err.message : 'Quelle konnte nicht hinzugefügt werden.',
      });
    } finally {
      setBeschaeftigt(false);
    }
  };

  const handleQuelleUmschalten = async (quelle: ThemeKatalogQuelleDto) => {
    setBeschaeftigt(true);
    setMeldung(null);
    try {
      await aktualisiereKatalogQuelleApi(apiFetch, quelle.id, { enabled: !quelle.enabled });
      await ladeDaten();
      await onContextRefresh().catch(() => undefined);
    } catch (err) {
      setMeldung({
        typ: 'fehler',
        text: err instanceof Error ? err.message : 'Quelle konnte nicht aktualisiert werden.',
      });
    } finally {
      setBeschaeftigt(false);
    }
  };

  const handleQuelleLoeschen = async (sourceId: string) => {
    setBeschaeftigt(true);
    setMeldung(null);
    try {
      await loescheKatalogQuelleApi(apiFetch, sourceId);
      setLoeschBestaetigungId(null);
      await ladeDaten();
      await onContextRefresh().catch(() => undefined);
      setMeldung({
        typ: 'ok',
        text: en ? 'Catalog source removed.' : 'Katalog-Quelle entfernt.',
      });
    } catch (err) {
      setMeldung({
        typ: 'fehler',
        text: err instanceof Error ? err.message : 'Quelle konnte nicht entfernt werden.',
      });
    } finally {
      setBeschaeftigt(false);
    }
  };

  const handleThemeUmschalten = async (theme: VerwaltetesThemeDto) => {
    if (theme.origin === 'bundled') return;
    setBeschaeftigt(true);
    setMeldung(null);
    try {
      await schalteKatalogThemeApi(apiFetch, theme.sourceId, theme.id, !theme.enabled);
      await ladeDaten();
      await onContextRefresh().catch(() => undefined);
    } catch (err) {
      setMeldung({
        typ: 'fehler',
        text: err instanceof Error ? err.message : 'Theme-Status konnte nicht geändert werden.',
      });
    } finally {
      setBeschaeftigt(false);
    }
  };

  const gefilterteThemes = useMemo(() => {
    const q = suchbegriff.trim().toLowerCase();
    return themes.filter((item) => {
      if (schemaFilter !== 'all' && item.preset.colorScheme !== schemaFilter) return false;
      if (!q) return true;
      return (
        item.preset.name.toLowerCase().includes(q) ||
        item.id.toLowerCase().includes(q) ||
        (item.preset.beschreibung ?? '').toLowerCase().includes(q) ||
        item.sourceLabel.toLowerCase().includes(q)
      );
    });
  }, [themes, suchbegriff, schemaFilter]);

  const anzahlEingebettet = themes.filter((t) => t.origin === 'bundled').length;
  const anzahlExtern = themes.filter((t) => t.origin === 'catalog').length;

  return (
    <div className="sideline-themepack-root">
      <section className="mx-auto max-w-6xl space-y-6">
      {/* Kopfzeile & Katalog-Quellen */}
      <div className="sl-card space-y-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Palette className="h-5 w-5 text-sl-accent shrink-0" aria-hidden="true" />
              <h1 className="font-display text-xl font-bold tracking-tight text-sl-heading">
                {en ? 'Theme Catalog & Sync' : 'Theme-Katalog & Synchronisation'}
              </h1>
            </div>
            <p className="max-w-3xl text-sm leading-relaxed text-sl-muted">
              {en
                ? 'Manage external HTTPS theme catalogs with ETag/SHA-256 verification and WCAG checks. Active theme selection always remains with each individual user.'
                : 'Verwalte externe HTTPS-Theme-Kataloge inkl. ETag/304, SHA-256-Prüfung und WCAG-Kontrastcheck. Die aktive Theme-Auswahl bleibt immer beim einzelnen Nutzer.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={beschaeftigt}
              onClick={() => setFormularOffen((v) => !v)}
              className="sl-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium whitespace-nowrap disabled:opacity-50"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{en ? 'Add HTTPS Catalog' : 'HTTPS-Katalog hinzufügen'}</span>
            </button>
            <button
              type="button"
              disabled={beschaeftigt}
              onClick={() => void handleAlleSynchronisieren()}
              className="sl-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold whitespace-nowrap disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${beschaeftigt ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{en ? 'Sync all sources' : 'Alle Quellen synchronisieren'}</span>
            </button>
          </div>
        </div>

        {meldung && (
          <div
            role="status"
            className={`flex items-center gap-2.5 rounded-lg border px-4 py-3 text-xs ${
              meldung.typ === 'ok'
                ? 'border-sl-success/40 bg-sl-canvas text-sl-success-text'
                : 'border-sl-danger/40 bg-sl-canvas text-sl-danger-text'
            }`}
          >
            {meldung.typ === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
            <span>{meldung.text}</span>
          </div>
        )}

        {formularOffen && (
          <form
            onSubmit={(e) => void handleQuelleErstellen(e)}
            className="grid grid-cols-1 gap-4 rounded-lg border border-sl-border bg-sl-canvas p-4 sm:grid-cols-12"
          >
            <label className="flex flex-col gap-1.5 text-xs font-medium text-sl-muted sm:col-span-4">
              <span>{en ? 'Catalog Name' : 'Katalog-Name'}</span>
              <input
                type="text"
                required
                value={neuesLabel}
                onChange={(e) => setNeuesLabel(e.target.value)}
                placeholder={en ? 'e.g. Club Custom Themes' : 'z. B. Vereins-Themes'}
                className="sl-input w-full px-3 py-2 text-xs"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-medium text-sl-muted sm:col-span-6">
              <span>{en ? 'Catalog URL (HTTPS only)' : 'Katalog-URL (nur HTTPS)'}</span>
              <input
                type="url"
                required
                value={neueUrl}
                onChange={(e) => setNeueUrl(e.target.value)}
                placeholder="https://raw.githubusercontent.com/.../catalog.json"
                className="sl-input w-full px-3 py-2 font-mono text-xs"
              />
            </label>
            <label className="flex flex-col gap-1.5 text-xs font-medium text-sl-muted sm:col-span-2">
              <span>TTL (Min.)</span>
              <input
                type="number"
                min={5}
                max={1440}
                value={neuesTtl}
                onChange={(e) => setNeuesTtl(e.target.value)}
                className="sl-input w-full px-3 py-2 font-mono text-xs"
              />
            </label>
            <div className="flex items-center justify-end gap-2 sm:col-span-12">
              <button
                type="button"
                onClick={() => setFormularOffen(false)}
                className="sl-btn-secondary px-3.5 py-1.5 text-xs"
              >
                {en ? 'Cancel' : 'Abbrechen'}
              </button>
              <button
                type="submit"
                disabled={beschaeftigt}
                className="sl-btn-primary px-4 py-1.5 text-xs disabled:opacity-50"
              >
                {en ? 'Save source' : 'Quelle speichern'}
              </button>
            </div>
          </form>
        )}

        <div className="divide-y divide-sl-border overflow-hidden rounded-lg border border-sl-border bg-sl-canvas">
          {laedt ? (
            <div className="p-4 text-xs text-sl-muted">
              {en ? 'Loading catalog sources…' : 'Katalog-Quellen werden geladen…'}
            </div>
          ) : quellen.length === 0 ? (
            <div className="p-4 text-xs text-sl-muted">
              {en ? 'No catalog sources configured.' : 'Keine Katalog-Quellen konfiguriert.'}
            </div>
          ) : (
            quellen.map((quelle) => (
              <div
                key={quelle.id}
                className="flex flex-wrap items-center justify-between gap-4 p-4"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Globe className="h-4 w-4 text-sl-muted shrink-0" aria-hidden="true" />
                    <span className="text-sm font-semibold text-sl-heading">{quelle.label}</span>
                    <span className="rounded border border-sl-border bg-sl-surface px-2 py-0.5 font-mono text-[10px] text-sl-muted">
                      {quelle.kind === 'official'
                        ? en
                          ? 'Official'
                          : 'Offiziell'
                        : en
                          ? 'Custom'
                          : 'Eigene Quelle'}
                    </span>
                    <span
                      className={`rounded border px-2 py-0.5 font-mono text-[10px] ${
                        quelle.enabled
                          ? 'border-sl-success/40 bg-sl-surface text-sl-success-text'
                          : 'border-sl-border bg-sl-surface text-sl-subtle'
                      }`}
                    >
                      {quelle.enabled ? (en ? 'Active' : 'Aktiv') : en ? 'Paused' : 'Pausiert'}
                    </span>
                  </div>
                  <div className="truncate font-mono text-xs text-sl-subtle">{quelle.url}</div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-sl-muted">
                    <span>
                      {en ? 'Last sync:' : 'Letzter Sync:'}{' '}
                      {formatDatum(quelle.lastFetchedAt, locale)}
                    </span>
                    <span>
                      {quelle.syncedThemeCount} / {quelle.themeCount}{' '}
                      {en ? 'themes cached' : 'Themes im Cache'}
                    </span>
                    {quelle.etag && (
                      <span className="font-mono text-[11px] text-sl-subtle">
                        ETag: {quelle.etag.slice(0, 18)}
                      </span>
                    )}
                  </div>
                  {quelle.lastError && (
                    <p className="text-xs text-sl-danger-text">{quelle.lastError}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={beschaeftigt}
                    onClick={() => void handleQuelleSynchronisieren(quelle.id)}
                    className="sl-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium disabled:opacity-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sync</span>
                  </button>
                  <button
                    type="button"
                    disabled={beschaeftigt}
                    onClick={() => void handleQuelleUmschalten(quelle)}
                    className="sl-btn-secondary px-3 py-1.5 text-xs font-medium disabled:opacity-50"
                  >
                    {quelle.enabled
                      ? en
                        ? 'Disable'
                        : 'Pausieren'
                      : en
                        ? 'Enable'
                        : 'Aktivieren'}
                  </button>
                  {quelle.kind === 'custom' &&
                    (loeschBestaetigungId === quelle.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={beschaeftigt}
                          onClick={() => void handleQuelleLoeschen(quelle.id)}
                          className="rounded-md bg-sl-danger px-3 py-1.5 text-xs font-semibold text-white"
                        >
                          {en ? 'Confirm' : 'Bestätigen'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setLoeschBestaetigungId(null)}
                          className="sl-btn-secondary px-3 py-1.5 text-xs"
                        >
                          {en ? 'Cancel' : 'Abbrechen'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={beschaeftigt}
                        onClick={() => setLoeschBestaetigungId(quelle.id)}
                        className="sl-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-sl-danger-text disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{en ? 'Remove' : 'Entfernen'}</span>
                      </button>
                    ))}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Übersicht aller verfügbaren Themes (Core-Grundstamm + synchronisierte Kataloge) */}
      <div className="sl-card space-y-5 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-sl-border pb-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-sl-heading">
              {en
                ? `Available Themes (${gefilterteThemes.length})`
                : `Verfügbare Themes (${gefilterteThemes.length})`}
            </h2>
            <p className="text-xs text-sl-muted">
              {en
                ? `${anzahlEingebettet} embedded offline fallback themes · ${anzahlExtern} synced from catalogs`
                : `${anzahlEingebettet} eingebettete Offline-Fallback-Themes · ${anzahlExtern} aus externen Katalogen`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex rounded-lg border border-sl-border bg-sl-canvas p-1 text-xs">
              {(['all', 'light', 'dark'] as const).map((modus) => (
                <button
                  key={modus}
                  type="button"
                  onClick={() => setSchemaFilter(modus)}
                  className={`rounded-md px-3 py-1 font-medium transition-colors ${
                    schemaFilter === modus
                      ? 'bg-sl-surface text-sl-heading shadow-xs'
                      : 'text-sl-muted hover:text-sl-primary'
                  }`}
                >
                  {modus === 'all'
                    ? en
                      ? 'All'
                      : 'Alle'
                    : modus === 'light'
                      ? en
                        ? 'Light'
                        : 'Hell'
                      : en
                        ? 'Dark'
                        : 'Dunkel'}
                </button>
              ))}
            </div>

            <div className="relative w-60">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-sl-muted"
                aria-hidden="true"
              />
              <input
                type="search"
                value={suchbegriff}
                onChange={(e) => setSuchbegriff(e.target.value)}
                placeholder={en ? 'Filter themes…' : 'Themes filtern…'}
                className="sl-input w-full py-1.5 pl-9 pr-3 text-xs"
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {gefilterteThemes.map((item) => {
            const p = item.preset;
            const canvas = p.tokens['--sl-bg-canvas'] ?? '#0B0E11';
            const topbar = p.tokens['--sl-bg-topbar'] ?? '#0F1318';
            const surface = p.tokens['--sl-bg-surface'] ?? '#13171D';
            const border = p.tokens['--sl-border'] ?? '#232933';
            const borderStrong = p.tokens['--sl-border-strong'] ?? border;
            const heading = p.tokens['--sl-text-heading'] ?? '#FFFFFF';
            const muted = p.tokens['--sl-text-muted'] ?? '#8B949E';
            const accent = p.tokens['--sl-accent'] ?? '#F59E0B';
            const accentContrast = p.tokens['--sl-accent-contrast'] ?? '#0B0E11';
            const borderWidth = p.tokens['--sl-border-width'] ?? '1px';
            const radiusMd = p.tokens['--sl-radius-md'] ?? '8px';
            const radiusSm = p.tokens['--sl-radius-sm'] ?? '4px';
            const cardStyle = p.style?.cardStyle ?? 'bordered';

            return (
              <article
                key={`${item.sourceId}:${item.id}`}
                className={`flex flex-col justify-between gap-4 rounded-lg border border-sl-border bg-sl-canvas p-4 ${
                  item.enabled ? '' : 'opacity-60'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-sm font-semibold text-sl-heading">
                      {p.name}
                    </h3>
                    <span className="rounded border border-sl-border bg-sl-surface px-2 py-0.5 font-mono text-[10px] text-sl-muted shrink-0">
                      {p.colorScheme === 'light' ? (en ? 'Light' : 'Hell') : en ? 'Dark' : 'Dunkel'}
                    </span>
                  </div>
                  {p.beschreibung && (
                    <p className="text-xs leading-relaxed text-sl-muted">{p.beschreibung}</p>
                  )}
                </div>

                <div className="space-y-3">
                  <div
                    className="overflow-hidden"
                    style={{
                      backgroundColor: canvas,
                      border: `${borderWidth} solid ${border}`,
                      borderRadius: radiusMd,
                      boxShadow:
                        cardStyle === 'brutalist' ? `3px 3px 0 0 ${borderStrong}` : undefined,
                    }}
                  >
                    <div
                      className="flex items-center justify-between px-3 py-2"
                      style={{
                        backgroundColor: topbar,
                        borderBottom: `${borderWidth} solid ${border}`,
                      }}
                    >
                      <span className="text-[11px] font-semibold" style={{ color: heading }}>
                        SidelineOS
                      </span>
                      <span
                        className="px-2 py-0.5 text-[10px] font-semibold"
                        style={{
                          backgroundColor: accent,
                          color: accentContrast,
                          borderRadius: radiusSm,
                        }}
                      >
                        {cardStyle}
                      </span>
                    </div>
                    <div className="p-2.5">
                      <div
                        className="space-y-0.5 px-2.5 py-2"
                        style={{
                          backgroundColor: surface,
                          border: `${borderWidth} solid ${border}`,
                          borderRadius: radiusSm,
                        }}
                      >
                        <div className="truncate text-[11px] font-semibold" style={{ color: heading }}>
                          {item.id}
                        </div>
                        <div className="truncate text-[10px]" style={{ color: muted }}>
                          v{item.version} · {p.typography?.display ?? 'plus-jakarta-sans'}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex min-w-0 items-center gap-1.5 text-sl-subtle">
                      <ShieldCheck className="h-3.5 w-3.5 text-sl-success-text shrink-0" />
                      <span className="truncate">
                        {item.origin === 'bundled'
                          ? en
                            ? 'Embedded Fallback'
                            : 'Eingebettet'
                          : item.sourceLabel}
                      </span>
                    </span>
                    {item.origin === 'catalog' && (
                      <button
                        type="button"
                        disabled={beschaeftigt}
                        onClick={() => void handleThemeUmschalten(item)}
                        className="rounded-md border border-sl-border bg-sl-surface px-2.5 py-1 text-[11px] font-medium text-sl-primary transition-colors hover:border-sl-border-strong disabled:opacity-50 shrink-0"
                      >
                        {item.enabled
                          ? en
                            ? 'Hide'
                            : 'Ausblenden'
                          : en
                            ? 'Enable'
                            : 'Freigeben'}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
      </section>
    </div>
  );
}

export default SystemThemeCatalogPanel;
