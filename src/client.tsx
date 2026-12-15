import { Component, type ErrorInfo, type ReactNode } from 'react';
import {
  definierePlugin,
  type PluginManifest,
  type PluginSettingsPanelProps,
} from '@sidelineos/plugin-sdk';
import manifest from '../plugin.json';
import { SystemThemeCatalogPanel } from './client/SystemThemeCatalogPanel.tsx';

class ThemePackFehlerGrenze extends Component<
  { children: ReactNode },
  { fehlerNachricht: string | null }
> {
  state = { fehlerNachricht: null as string | null };

  static getDerivedStateFromError(error: unknown) {
    return {
      fehlerNachricht: error instanceof Error ? error.message : String(error),
    };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('[SidelineOS-themepack] Render-Fehler:', error, info.componentStack);
  }

  render() {
    if (this.state.fehlerNachricht) {
      return (
        <div
          role="alert"
          className="rounded-xl border border-sl-danger bg-sl-surface p-5 text-sm text-sl-danger-text space-y-2"
        >
          <p className="font-semibold">Theme-Katalog konnte nicht gerendert werden.</p>
          <p className="font-mono text-xs">{this.state.fehlerNachricht}</p>
        </div>
      );
    }
    return this.props.children;
  }
}

function ThemePackSettingsPanel(props: PluginSettingsPanelProps) {
  return (
    <div className="sideline-themepack-root">
      <ThemePackFehlerGrenze>
        <SystemThemeCatalogPanel {...props} />
      </ThemePackFehlerGrenze>
    </div>
  );
}

/**
 * Headless Theme-Plugin für SidelineOS-Core (SDK v3.0 + Theme Engine 2.0).
 * - Die 9 eingebetteten Presets in `plugin.json` dienen als sofort nutzbarer Offline-Grundstamm.
 * - Über das System-Admin-Panel `/admin/system/theme-catalog` können externe HTTPS-Kataloge synchronisiert werden.
 */
export default definierePlugin({
  manifest: manifest as PluginManifest,
  SettingsPanel: ThemePackSettingsPanel,
});
