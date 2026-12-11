import type { PluginThemePreset } from '@sidelineos/plugin-sdk';

export type ApiFetchFn = (subPfad: string, init?: RequestInit) => Promise<Response>;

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

export interface SyncQuelleAntwort {
  source: ThemeKatalogQuelleDto;
  notModified: boolean;
  downloadedCount: number;
  skippedCount: number;
  removedCount: number;
  warnings: string[];
}

export interface SyncAlleAntwort {
  results: Array<{
    sourceId: string;
    ok: boolean;
    notModified?: boolean;
    downloadedCount?: number;
    warnings?: string[];
    error?: string;
  }>;
}

async function apiJson<T>(apiFetch: ApiFetchFn, pfad: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (init?.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  const res = await apiFetch(pfad, { ...init, headers });
  const text = await res.text();
  let parsed: Record<string, unknown> = {};
  if (text) {
    try {
      parsed = JSON.parse(text) as Record<string, unknown>;
    } catch {
      parsed = {};
    }
  }
  if (!res.ok) {
    const msg =
      typeof parsed.fehler === 'string'
        ? parsed.fehler
        : `Anfrage fehlgeschlagen (HTTP ${res.status}).`;
    throw new Error(msg);
  }
  return parsed as T;
}

export async function ladeKatalogQuellenApi(
  apiFetch: ApiFetchFn
): Promise<ThemeKatalogQuelleDto[]> {
  const data = await apiJson<{ sources: ThemeKatalogQuelleDto[] }>(apiFetch, '/catalog-sources');
  return data.sources ?? [];
}

export async function erstelleKatalogQuelleApi(
  apiFetch: ApiFetchFn,
  payload: { label: string; url: string; cacheTtlMinutes?: number }
): Promise<ThemeKatalogQuelleDto> {
  const data = await apiJson<{ source: ThemeKatalogQuelleDto }>(apiFetch, '/catalog-sources', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  return data.source;
}

export async function aktualisiereKatalogQuelleApi(
  apiFetch: ApiFetchFn,
  sourceId: string,
  patch: { label?: string; url?: string; enabled?: boolean; cacheTtlMinutes?: number }
): Promise<ThemeKatalogQuelleDto> {
  const data = await apiJson<{ source: ThemeKatalogQuelleDto }>(
    apiFetch,
    `/catalog-sources/${encodeURIComponent(sourceId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }
  );
  return data.source;
}

export async function loescheKatalogQuelleApi(
  apiFetch: ApiFetchFn,
  sourceId: string
): Promise<void> {
  await apiJson<{ deleted: boolean }>(
    apiFetch,
    `/catalog-sources/${encodeURIComponent(sourceId)}`,
    { method: 'DELETE' }
  );
}

export async function synchronisiereQuelleApi(
  apiFetch: ApiFetchFn,
  sourceId: string
): Promise<SyncQuelleAntwort> {
  return apiJson<SyncQuelleAntwort>(
    apiFetch,
    `/catalog-sources/${encodeURIComponent(sourceId)}/sync`,
    { method: 'POST' }
  );
}

export async function synchronisiereAlleQuellenApi(
  apiFetch: ApiFetchFn
): Promise<SyncAlleAntwort> {
  return apiJson<SyncAlleAntwort>(apiFetch, '/catalog-sources/sync-all', {
    method: 'POST',
  });
}

export async function ladeVerwalteteThemesApi(
  apiFetch: ApiFetchFn
): Promise<VerwaltetesThemeDto[]> {
  const data = await apiJson<{ themes: VerwaltetesThemeDto[] }>(apiFetch, '/themes');
  return data.themes ?? [];
}

export async function schalteKatalogThemeApi(
  apiFetch: ApiFetchFn,
  sourceId: string,
  themeId: string,
  enabled: boolean
): Promise<void> {
  await apiJson<{ updated: boolean }>(
    apiFetch,
    `/themes/${encodeURIComponent(sourceId)}/${encodeURIComponent(themeId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({ enabled }),
    }
  );
}
