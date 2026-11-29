import fs from 'node:fs/promises';
import path from 'node:path';

const ROOT_DIR = path.resolve(import.meta.dirname, '..');

/**
 * Liest alle aktiven Theme-Dateien aus `themes/<id>.json` (Dateien mit `_` werden ignoriert)
 * und sortiert sie deterministisch (Hell vor Dunkel, danach alphabetisch nach ID).
 */
export async function ladeThemeDateien(themesDir = path.join(ROOT_DIR, 'themes')) {
  const eintraege = await fs.readdir(themesDir, { withFileTypes: true });
  const dateien = eintraege
    .filter((e) => e.isFile() && !e.name.startsWith('_') && e.name.toLowerCase().endsWith('.json'))
    .map((e) => e.name)
    .sort((a, b) => a.localeCompare(b, 'en'));

  const presets = [];
  const geseheneIds = new Set();

  for (const dateiname of dateien) {
    const vollPfad = path.join(themesDir, dateiname);
    let daten;
    try {
      daten = JSON.parse(await fs.readFile(vollPfad, 'utf8'));
    } catch (err) {
      throw new Error(`Ungültiges JSON in themes/${dateiname}: ${err instanceof Error ? err.message : String(err)}`);
    }

    if (!daten || typeof daten !== 'object' || Array.isArray(daten)) {
      throw new Error(`themes/${dateiname} muss ein JSON-Objekt enthalten.`);
    }

    const erwarteterName = `${String(daten.id ?? '')}.json`;
    if (dateiname !== erwarteterName) {
      throw new Error(
        `Dateiname themes/${dateiname} stimmt nicht mit preset.id ("${String(daten.id ?? '')}") überein (erwartet: ${erwarteterName}).`
      );
    }

    if (geseheneIds.has(daten.id)) {
      throw new Error(`Doppelte Theme-ID "${daten.id}" in themes/${dateiname}.`);
    }
    geseheneIds.add(daten.id);
    presets.push(daten);
  }

  // Deterministische Reihenfolge: Light-Themes zuerst, danach alphabetisch nach ID
  presets.sort((a, b) => {
    const rangA = a.colorScheme === 'light' ? 0 : 1;
    const rangB = b.colorScheme === 'light' ? 0 : 1;
    if (rangA !== rangB) return rangA - rangB;
    return String(a.id).localeCompare(String(b.id), 'en');
  });

  return presets;
}

/**
 * Synchronisiert das `themes`-Array in `plugin.json` aus `themes/*.json`.
 */
export async function synchronisierePluginManifest(rootDir = ROOT_DIR) {
  const manifestPfad = path.join(rootDir, 'plugin.json');
  const themesDir = path.join(rootDir, 'themes');

  const manifest = JSON.parse(await fs.readFile(manifestPfad, 'utf8'));
  const presets = await ladeThemeDateien(themesDir);

  const neu = { ...manifest, themes: presets };
  const formatiert = `${JSON.stringify(neu, null, 2)}\n`;
  const aktuell = await fs.readFile(manifestPfad, 'utf8');

  if (aktuell !== formatiert) {
    await fs.writeFile(manifestPfad, formatiert, 'utf8');
  }

  return presets;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  synchronisierePluginManifest()
    .then((presets) => {
      console.log(`plugin.json synchronisiert: ${presets.length} Themes aus themes/*.json geladen.`);
    })
    .catch((err) => {
      console.error('Theme-Synchronisation fehlgeschlagen:', err);
      process.exitCode = 1;
    });
}
