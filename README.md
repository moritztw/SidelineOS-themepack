# SidelineOS-themepack

Theme-Pack-Plugin für [SidelineOS-Core](https://github.com/moritztw/SidelineOS-core) (`>= 0.2.0`) auf Basis von `@sidelineos/plugin-sdk` **v2.0** und **Theme Engine 2.0**.

## Funktionen (v0.4.0)

* **9 eingebettete Offline-Themes (`themes/*.json`):** Sofort nutzbarer, kuratierter Grundstamm (5 Hell, 4 Dunkel) direkt in `plugin.json` — funktioniert vollständig ohne Internetzugang.
* **Dynamischer HTTPS-Theme-Katalog (`/admin/system/theme-catalog`):** System-Admins können den offiziellen Katalog (`https://raw.githubusercontent.com/moritztw/SidelineOS-theme-catalog/main/catalog.json`) sowie eigene HTTPS-Kataloge verwalten und per Klick synchronisieren.
* **Sicherheit & Validierung:** Striktes HTTPS-Only, SSRF-Schutz (blockiert lokale/private IP-Bereiche & Metadaten-Endpoints), ETag / HTTP 304, SHA-256-Prüfsummenverifikation, vollständige Prüfung aller 38 `--sl-*`-Tokens, erlaubter Core-Font-Presets und strenger WCAG-Kontrastwerte.
* **Lokaler DB-Cache (`plugin_themepack`):** Validierte Themes werden im isolierten Plugin-Schema (`migrations/001_themepack_schema.sql`) zwischengespeichert und über `listThemePresets` sowie `GET /themes` bereitgestellt. Die aktive Theme-Wahl bleibt immer rein nutzerbezogen.
* **Statisches Katalog-Template (`catalog-repo/`):** Eigenständige Vorlage für das separate Repository `moritztw/SidelineOS-theme-catalog` inkl. `catalog.json`, Starter-Themes, `scripts/validate-catalog.mjs` (`--update-hashes`), GitHub-Actions-CI und `AI_HANDSHAKE.md`.

## Enthaltene Offline-Themes (`themes/*.json`)

* **Hell:** `sideline-daylight`, `generatepress-clean`, `ashe-warm`, `studio-flow`, `outdoor-high-contrast`
* **Dunkel:** `matchday-glass`, `smartmag-editorial`, `tactics-blueprint`, `pitch-oled`

## Neues Theme anlegen

1. `themes/_vorlage.json` kopieren und unter `themes/<theme-id>.json` speichern (Dateiname muss exakt der `"id"` im JSON entsprechen; Dateien mit `_` werden ignoriert).
2. `id`, `name`, `beschreibung`, `colorScheme`, `tokens` (38 `--sl-*`-Tokens), `style`, `backdrop` und `typography` anpassen.
3. Synchronisieren & testen:
   ```bash
   npm test
   ```
   `npm run build` schreibt automatisch alle `themes/*.json` deterministisch in `plugin.json` und baut `dist/client.js` sowie `dist/server.js`.

## Entwicklung & lokale Vorschau

```bash
npm install
npm run dev              # Lokales Theme-Engine-2.0-Studio + Sysadmin-Katalog-Vorschau auf Port 3000
npm run sync:themes      # Synchronisiert themes/*.json -> plugin.json
npm run validate:catalog # Prüft catalog-repo/ (Schema, Tokens, WCAG, SHA-256)
npm run lint             # TypeScript-Prüfung (tsc --noEmit)
npm test                 # Build + Manifest-, Theme-Engine-2.0-, SSRF-, Katalog-Sync- & Archiv-Tests
npm run pack:plugin      # Erzeugt build-release/themepack.tar.gz (+ .sha256 + plugin.json)
```
