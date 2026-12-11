# AI Handshake — SidelineOS-theme-catalog

Kompakte Arbeitsgrundlage für Contributoren und KI-Assistenten beim Erweitern dieses statischen Theme-Katalogs.

## Zweck & Grenze
- Dieses Repository enthält **ausschließlich statische JSON-Dateien** für die SidelineOS Theme Engine 2.0 (`schemaVersion: 2`) plus ein abhängigkeitsfreies Validierungsskript (`scripts/validate-catalog.mjs`).
- Es gibt keinen Build-Schritt, keine `node_modules` und keinen ausführbaren Code in den Themes.
- Externe Schriftdateien, externe Bild-URLs oder `customCss` sind verboten. Nur die im SidelineOS-Core eingebauten Font-Presets (`plus-jakarta-sans`, `dm-sans`, `manrope`, `outfit`, `bricolage-grotesque`, `barlow-condensed`, `public-sans`, `fraunces`, `lora`, `jetbrains-mono`, `ibm-plex-mono`, `system-sans`, `system-serif`, `system-mono`) sind zulässig.

## Pflicht-Kontrakt (`catalog.json`)
- `schemaVersion`: immer `1`
- `themes[]`: maximal 40 Einträge, jeder mit:
  - `id`: eindeutiger Slug (`^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$`)
  - `name`, `beschreibung`, `colorScheme` (`"light"` | `"dark"`)
  - `version`: SemVer (z. B. `"1.0.0"`)
  - `minThemeEngineVersion`: `2`
  - `themePath`: exakt `"themes/<id>.json"` (kein `..`, keine absolute URL)
  - `sha256`: 64-stelliger Kleinbuchstaben-Hex-Hash der rohen UTF-8-Datei

## Pflicht-Qualität pro Theme (`themes/<id>.json`)
- Alle 38 `--sl-*`-Tokens vollständig und im zulässigen Wertebereich.
- WCAG-Kontraste:
  - `--sl-text-heading` & `--sl-text-primary` >= `7.0:1` gegen Canvas, Surface, Topbar und Elevated
  - `--sl-text-muted` & `--sl-text-subtle` >= `4.5:1` gegen Canvas, Surface, Topbar und Elevated
  - `--sl-accent-contrast` >= `4.5:1` gegen `--sl-accent` und `--sl-accent-hover`
  - Status-Textfarben (`--sl-danger-text`, `--sl-success-text`, `--sl-warning-text`, `--sl-info-text`) >= `4.5:1` gegen Canvas und Surface

## Vor jedem Commit / PR
```bash
node scripts/validate-catalog.mjs --update-hashes
node scripts/validate-catalog.mjs
```
