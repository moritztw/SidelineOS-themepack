import { definierePlugin, type PluginManifest } from '@sidelineos/plugin-sdk';
import manifest from '../plugin.json';

/**
 * Headless Theme-Plugin für SidelineOS-Core (SDK v2.0).
 * Alle Presets werden deklarativ aus `plugin.json` (generiert aus `themes/*.json`) geladen.
 */
export default definierePlugin({
  manifest: manifest as PluginManifest,
});
