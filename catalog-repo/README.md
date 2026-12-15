# SidelineOS-theme-catalog

Offizielles, statisches Theme-Katalog-Repository für [SidelineOS-themepack](https://github.com/moritztw/SidelineOS-themepack) und **SidelineOS Theme Engine 2.0**.

Über dieses Repository werden neue Community- und Saison-Themes per HTTPS (`catalog.json`) bereitgestellt — ganz ohne neues Plugin-Release. Das ThemePack-Plugin prüft beim Synchronisieren automatisch ETag/HTTP 304, SHA-256-Prüfsummen, alle 38 `--sl-*`-Tokens, erlaubte Core-Schrift-Presets sowie strenge WCAG-Kontrastwerte.

## Live-Katalog-URL

```text
https://raw.githubusercontent.com/moritztw/SidelineOS-theme-catalog/main/catalog-repo/catalog.json
```

Diese URL ist in `SidelineOS-themepack` (`>= 0.4.0`) standardmäßig als offizielle Quelle hinterlegt und kann im System-Admin-Panel unter **`/admin/system/theme-catalog`** synchronisiert werden.

## Struktur

```text
.
├── catalog.json                  # Katalog-Index (schemaVersion: 1) mit SHA-256-Prüfsummen
├── themes/
│   ├── _vorlage.json             # Vorlage für neue Theme-Engine-2.0-Themes
│   ├── nordic-frost.json         # Hell (Glass + Radial-Glow)
│   ├── sunset-clay.json          # Hell (Elevated + Lora Serif)
│   └── forest-turf.json          # Dunkel (Bordered + Subtle-Dots)
├── scripts/
│   └── validate-catalog.mjs      # Abhängigkeitsfreier Validator (Node >= 20)
├── .github/workflows/
│   └── validate.yml              # CI-Prüfung für jeden Push & Pull Request
└── AI_HANDSHAKE.md               # Kompakte Konventionen für KI-Assistenten & Contributoren
```

## Neues Theme einreichen

1. `themes/_vorlage.json` nach `themes/<deine-theme-id>.json` kopieren (Kleinbuchstaben, Ziffern, Bindestriche).
2. Alle 38 `--sl-*`-Tokens, `style`, `backdrop` und `typography` (nur integrierte Core-Font-Presets) anpassen.
3. Neuen Eintrag in `catalog.json` unter `themes` ergänzen (`id`, `name`, `beschreibung`, `colorScheme`, `version`, `minThemeEngineVersion: 2`, `themePath`, `sha256`).
4. Hashes automatisch berechnen und Katalog lokal prüfen:
   ```bash
   node scripts/validate-catalog.mjs --update-hashes
   node scripts/validate-catalog.mjs
   ```
5. Pull Request erstellen — der GitHub-Actions-Workflow `Validate Theme Catalog` prüft das Theme automatisch.

## Lizenz

AGPL-3.0-only (analog zu SidelineOS-Core und SidelineOS-themepack).
