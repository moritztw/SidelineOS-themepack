import type {
  PluginBackendAnfrage,
  PluginBackendAntwort,
  PluginBackendKontext,
  PluginDbScope,
  PluginManifest,
  SidelineBackendPlugin,
} from '@sidelineos/plugin-sdk';
import sql001 from '../migrations/001_themepack_schema.sql';
import manifest from '../plugin.json';
import {
  ThemePackBackendFehler,
  aktualisiereKatalogQuelle,
  erstelleKatalogQuelle,
  listeAktiveThemePresets,
  listeKatalogQuellen,
  listeVerwalteteThemes,
  loescheKatalogQuelle,
  setzeKatalogThemeAktiv,
  synchronisiereAlleAktivenQuellen,
  synchronisiereKatalogQuelle,
  type ThemePackServerDeps,
} from './server/catalogSync.ts';
import { UnsichereUrlFehler } from './server/urlGuard.ts';

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function normalisierePfad(rawPfad: string): string {
  const bereinigt = rawPfad.replace(/\/+$/, '');
  return bereinigt || '/';
}

function fehlerAntwort(err: unknown): PluginBackendAntwort {
  if (err instanceof ThemePackBackendFehler) {
    return { status: err.status, body: { fehler: err.message, code: err.code } };
  }
  if (err instanceof UnsichereUrlFehler) {
    return { status: err.status, body: { fehler: err.message, code: err.code } };
  }
  return {
    status: 500,
    body: {
      fehler: err instanceof Error ? err.message : 'Interner Fehler im ThemePack-Plugin.',
      code: 'INTERNAL_ERROR',
    },
  };
}

export function erstelleThemePackBackendPlugin(
  deps: ThemePackServerDeps = {}
): SidelineBackendPlugin {
  return {
    manifest: manifest as PluginManifest,
    migrations: [
      {
        name: '001_themepack_schema.sql',
        sql: sql001,
      },
    ],

    async listThemePresets({ db }) {
      return listeAktiveThemePresets(db, deps);
    },

    async handlePublicRequest(req, db: PluginDbScope): Promise<PluginBackendAntwort> {
      try {
        const pfad = normalisierePfad(req.path);
        const method = req.method.toUpperCase();
        if (method === 'GET' && (pfad === '/themes' || pfad === '/presets')) {
          const themes = await listeAktiveThemePresets(db, deps);
          return { status: 200, body: { themes } };
        }
        return { status: 404, body: { fehler: 'Öffentlicher Endpunkt nicht gefunden.' } };
      } catch (err) {
        return fehlerAntwort(err);
      }
    },

    async handleRequest(
      req: PluginBackendAnfrage,
      ctx: PluginBackendKontext
    ): Promise<PluginBackendAntwort> {
      try {
        const method = req.method.toUpperCase();
        const pfad = normalisierePfad(req.path);
        const body = asRecord(req.body);

        // Nur Sysadmins dürfen Katalog-Quellen verwalten & synchronisieren
        if (pfad.startsWith('/catalog-sources') || pfad.startsWith('/themes')) {
          if (method !== 'GET' && !ctx.user?.istSysadmin) {
            return {
              status: 403,
              body: {
                fehler: 'Nur System-Administratoren dürfen Theme-Kataloge verwalten.',
                code: 'FORBIDDEN',
              },
            };
          }
        }

        // GET /catalog-sources
        if (method === 'GET' && pfad === '/catalog-sources') {
          if (!ctx.user?.istSysadmin) {
            return { status: 403, body: { fehler: 'Sysadmin-Berechtigung erforderlich.' } };
          }
          const sources = await listeKatalogQuellen(ctx.db, deps);
          return { status: 200, body: { sources } };
        }

        // POST /catalog-sources
        if (method === 'POST' && pfad === '/catalog-sources') {
          const source = await erstelleKatalogQuelle(ctx.db, body, deps);
          return { status: 201, body: { source } };
        }

        // POST /catalog-sources/sync-all
        if (method === 'POST' && pfad === '/catalog-sources/sync-all') {
          const result = await synchronisiereAlleAktivenQuellen(ctx.db, deps);
          return { status: 200, body: result };
        }

        // POST /catalog-sources/:sourceId/sync
        const syncMatch = /^\/catalog-sources\/([^/]+)\/sync$/.exec(pfad);
        if (method === 'POST' && syncMatch) {
          const sourceId = decodeURIComponent(syncMatch[1]);
          const result = await synchronisiereKatalogQuelle(ctx.db, sourceId, deps);
          return { status: 200, body: result };
        }

        // PATCH / DELETE /catalog-sources/:sourceId
        const sourceMatch = /^\/catalog-sources\/([^/]+)$/.exec(pfad);
        if (sourceMatch) {
          const sourceId = decodeURIComponent(sourceMatch[1]);
          if (method === 'PATCH') {
            const source = await aktualisiereKatalogQuelle(ctx.db, sourceId, body, deps);
            return { status: 200, body: { source } };
          }
          if (method === 'DELETE') {
            await loescheKatalogQuelle(ctx.db, sourceId, deps);
            return { status: 200, body: { deleted: true } };
          }
        }

        // GET /themes (liefert eingebettete + synchronisierte Katalog-Themes)
        if (method === 'GET' && pfad === '/themes') {
          const themes = await listeVerwalteteThemes(ctx.db, deps);
          return { status: 200, body: { themes } };
        }

        // PATCH /themes/:sourceId/:themeId (einzelnes externes Katalog-Theme aktivieren/deaktivieren)
        const themeToggleMatch = /^\/themes\/([^/]+)\/([^/]+)$/.exec(pfad);
        if (method === 'PATCH' && themeToggleMatch) {
          const sourceId = decodeURIComponent(themeToggleMatch[1]);
          const themeId = decodeURIComponent(themeToggleMatch[2]);
          if (sourceId === 'bundled') {
            return {
              status: 400,
              body: {
                fehler: 'Eingebettete Core-Fallback-Themes bleiben immer verfügbar.',
                code: 'BUNDLED_IMMUTABLE',
              },
            };
          }
          const ok = await setzeKatalogThemeAktiv(ctx.db, sourceId, themeId, Boolean(body.enabled));
          if (!ok) {
            return { status: 404, body: { fehler: 'Katalog-Theme nicht gefunden.' } };
          }
          return { status: 200, body: { updated: true } };
        }

        return { status: 404, body: { fehler: `Unbekannter Endpunkt: ${method} ${pfad}` } };
      } catch (err) {
        return fehlerAntwort(err);
      }
    },
  };
}

export const backendPlugin = erstelleThemePackBackendPlugin();
export default backendPlugin;
