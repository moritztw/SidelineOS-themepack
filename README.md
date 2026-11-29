# SidelineOS-themepack

Headless Theme-Pack-Plugin für [SidelineOS-Core](https://github.com/moritztw/SidelineOS-core) (`>= 0.2.0`) auf Basis von `@sidelineos/plugin-sdk` **v2.0**.

Alle Themes werden deklarativ über `plugin.json` (`navigation.surface: "headless"`, `permissions: ["theme:presets"]`) bereitgestellt – ohne zusätzliche UI-Komponenten im Core.

## Neues Theme anlegen

Jedes Theme liegt als eigene JSON-Datei im Ordner `themes/`:

1. `themes/_vorlage.json` kopieren und unter `themes/<theme-id>.json` speichern (Dateiname muss exakt der `"id"` im JSON entsprechen; Dateien mit `_` werden ignoriert).
2. `id`, `name`, `beschreibung`, `colorScheme` (`"light"` oder `"dark"`), `overrideTeamAccent` und alle 19 `--sl-*`-Farbtokens anpassen.
3. Prüfen & synchronisieren:
   ```bash
   npm test
   ```
   `npm run build` (und damit auch `npm test` sowie `npm run pack:plugin`) aktualisiert automatisch das `themes`-Array in `plugin.json` und prüft alle 19 Tokens sowie WCAG-AA/AAA-Kontrastwerte.

## Entwicklung & lokale Vorschau

```bash
npm install --legacy-peer-deps
npm run dev          # Lokales Vorschau-Studio auf Port 3000 (lädt themes/*.json live)
npm run sync:themes  # Synchronisiert themes/*.json -> plugin.json
npm run lint         # TypeScript-Prüfung (tsc --noEmit)
npm test             # Build + Manifest-, Sync-, Kontrast- & Archiv-Tests
npm run pack:plugin  # Erzeugt build-release/themepack.tar.gz (+ .sha256 + plugin.json)
```

## Release-Artefakte (SDK v2.0)

Beim Pushen eines Git-Tags `v*` veröffentlicht GitHub Actions automatisch:
- `themepack.tar.gz` (`plugin.json` + `dist/client.js`)
- `themepack.tar.gz.sha256`
- `plugin.json`
