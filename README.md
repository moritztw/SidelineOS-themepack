# SidelineOS-themepack

Headless Theme-Pack-Plugin für [SidelineOS-Core](https://github.com/moritztw/SidelineOS-core) (`>= 0.2.0`) auf Basis von `@sidelineos/plugin-sdk` **v2.0** und **Theme Engine 2.0**.

Alle **9 kuratierten Themes** (5 Hell, 4 Dunkel) werden rein deklarativ über `plugin.json` (`navigation.surface: "headless"`, `permissions: ["theme:presets"]`) mit vollständiger Unterstützung für Farben, Radien, Rahmen, Kartenstile (`bordered` / `elevated` / `glass` / `brutalist`), Schatten, Backdrops und integrierte Core-Font-Presets ausgeliefert.

## Enthaltene Themes (`themes/*.json`)

* **Hell:** `sideline-daylight`, `generatepress-clean`, `ashe-warm`, `studio-flow`, `outdoor-high-contrast`
* **Dunkel:** `matchday-glass`, `smartmag-editorial`, `tactics-blueprint`, `pitch-oled`

## Neues Theme anlegen

1. `themes/_vorlage.json` kopieren und unter `themes/<theme-id>.json` speichern (Dateiname muss exakt der `"id"` im JSON entsprechen; Dateien mit `_` werden ignoriert).
2. `id`, `name`, `beschreibung`, `colorScheme`, `tokens` (38 `--sl-*`-Tokens), `style`, `backdrop` und `typography` anpassen.
3. Synchronisieren & testen:
   ```bash
   npm test
   ```
   `npm run build` (sowie `npm test` und `npm run pack:plugin`) schreibt automatisch alle `themes/*.json` deterministisch in `plugin.json` und prüft alle Token-Wertebereiche, Font-Presets sowie WCAG-Kontraste.

## Entwicklung & lokale Vorschau

```bash
npm install
npm run dev          # Lokales Theme-Engine-2.0-Vorschau-Studio auf Port 3000
npm run sync:themes  # Synchronisiert themes/*.json -> plugin.json
npm run lint         # TypeScript-Prüfung (tsc --noEmit)
npm test             # Build + Manifest-, Sync-, Theme-Engine-2.0-, WCAG- & Archiv-Tests
npm run pack:plugin  # Erzeugt build-release/themepack.tar.gz (+ .sha256 + plugin.json)
```
