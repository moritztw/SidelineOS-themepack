declare module '@sidelineos/plugin-sdk' {
  import type { ComponentType, ReactNode } from 'react';

  export type UnterstuetzteSprache = 'de' | 'en';
  export type PluginId = string;
  export type ProfilSichtbarkeit = 'private' | 'org' | 'public';

  export type SpaceKind =
    | 'club'
    | 'department'
    | 'team'
    | 'unit'
    | 'event'
    | 'group'
    | 'project';

  export type SpaceRolle = 'SPACE_ADMIN' | 'STAFF' | 'MEMBER' | 'GUEST';
  export type SpaceStatus = 'ACTIVE' | 'ARCHIVED' | 'LOCKED';
  export type SpaceVisibility = 'private' | 'org' | 'public';
  export type SpaceJoinPolicy = 'invite_only' | 'approval' | 'open';
  export type SpaceStorageMode = 'own' | 'inherit_parent';
  export type MitgliedschaftStatus = 'ACTIVE' | 'PENDING' | 'SUSPENDED';

  export type PrincipalRef =
    | `user:${string}`
    | `space:${string}`
    | `space-role:${string}:${SpaceRolle}`;

  export type GrantPermission = 'read' | 'comment' | 'write';

  export type ScopeTyp = 'user' | 'space';
  export type PluginScopeEbene = 'user' | 'space' | 'global';
  export type SettingsPanelZiel = 'account' | 'space' | 'system';
  export type NotificationPrioritaet = 'info' | 'warning' | 'urgent';

  export const SIDELINE_SDK_VERSION: '3.0';
  export type PluginSdkVersion = typeof SIDELINE_SDK_VERSION;

  export type PluginCatalogCategory =
    | 'core'
    | 'dev'
    | 'tactics'
    | 'creation'
    | 'organisation'
    | 'community'
    | 'data';

  export type PluginNavigationSection =
    | 'overview'
    | 'organisation'
    | 'tactics'
    | 'creation'
    | 'members'
    | 'community'
    | 'tools';

  export interface BenutzerKonto {
    uuid: string;
    benutzername: string;
    vollerName: string;
    email: string;
    istSysadmin: boolean;
    preferredLocale: UnterstuetzteSprache;
    preferredTheme?: string;
    profileVisibility?: ProfilSichtbarkeit;
    actorUri?: string | null;
    homeInstance?: string | null;
    metadata: Record<string, unknown>;
    erstelltAm: string;
  }

  export interface SpaceKontext {
    id: string;
    parentSpaceId: string | null;
    rootSpaceId: string;
    depth: 0 | 1 | 2 | 3;
    slug: string;
    name: string;
    kind: SpaceKind;
    description: string;
    accentColor: string;
    visibility: SpaceVisibility;
    joinPolicy: SpaceJoinPolicy;
    memberListVisibility: 'members' | 'admins_only';
    status: SpaceStatus;
    lockOwnerNode?: string | null;
    lockExpiresAt?: string | null;
    inheritParentAdmins: boolean;
    storageMode: SpaceStorageMode;
    storageNodeId: string;
    storageQuotaBytes: number | null;
    storageUsedBytes: number;
    storageSoftLimitPercent: number;
    actorUri?: string | null;
    homeInstance?: string | null;
    metadata: Record<string, unknown>;
    createdAt: string;
  }

  export interface SpaceBreadcrumbEintrag {
    id: string;
    name: string;
    slug: string;
    kind: SpaceKind;
    depth: 0 | 1 | 2 | 3;
  }

  export interface SpaceLockInfo {
    ownerNode: string;
    expiresAt: string | null;
  }

  export interface MemberSpaceSummary {
    spaceId: string;
    parentSpaceId: string | null;
    rootSpaceId: string;
    depth: 0 | 1 | 2 | 3;
    slug: string;
    name: string;
    kind: SpaceKind;
    accentColor: string;
    status: SpaceStatus;
    effectiveRole: SpaceRolle;
    tags: string[];
  }

  export interface ActiveScope {
    type: ScopeTyp;
    spaceId?: string;
  }

  // Theme Engine 2.0 Tokens & Typen
  export type SidelineCssToken =
    | '--sl-color-scheme'
    | '--sl-bg-canvas'
    | '--sl-bg-topbar'
    | '--sl-bg-surface'
    | '--sl-bg-elevated'
    | '--sl-bg-hover'
    | '--sl-bg-active'
    | '--sl-bg-overlay'
    | '--sl-border'
    | '--sl-border-strong'
    | '--sl-text-heading'
    | '--sl-text-primary'
    | '--sl-text-muted'
    | '--sl-text-subtle'
    | '--sl-accent'
    | '--sl-accent-hover'
    | '--sl-accent-contrast'
    | '--sl-accent-soft'
    | '--sl-ring-focus'
    | '--sl-danger'
    | '--sl-danger-text'
    | '--sl-success'
    | '--sl-success-text'
    | '--sl-warning'
    | '--sl-warning-text'
    | '--sl-info'
    | '--sl-info-text'
    | '--sl-radius-sm'
    | '--sl-radius-md'
    | '--sl-radius-lg'
    | '--sl-border-width'
    | '--sl-accent-bar-height'
    | '--sl-backdrop-blur'
    | '--sl-surface-opacity'
    | '--sl-topbar-opacity'
    | '--sl-font-weight-heading'
    | '--sl-letter-spacing-body'
    | '--sl-letter-spacing-heading';

  export type ThemeCardStyle = 'bordered' | 'elevated' | 'glass' | 'brutalist';
  export type ThemeNavStyle = 'underline' | 'segmented' | 'minimal';
  export type ThemeSidebarStyle = 'floating' | 'docked';
  export type ThemeButtonStyle = 'solid' | 'soft' | 'outline';
  export type ThemeDensity = 'compact' | 'comfortable' | 'spacious';
  export type ThemeShadowPreset = 'none' | 'subtle' | 'soft' | 'crisp' | 'hard';
  export type ThemeMotionPreset = 'smooth' | 'snappy' | 'reduced';
  export type ThemeBackdropType =
    | 'none'
    | 'radial-glow'
    | 'linear-gradient'
    | 'subtle-grid'
    | 'subtle-dots';

  export type CoreFontPresetId =
    | 'plus-jakarta-sans'
    | 'dm-sans'
    | 'manrope'
    | 'outfit'
    | 'bricolage-grotesque'
    | 'barlow-condensed'
    | 'public-sans'
    | 'fraunces'
    | 'lora'
    | 'jetbrains-mono'
    | 'ibm-plex-mono'
    | 'system-sans'
    | 'system-serif'
    | 'system-mono';

  export interface PluginThemeStyleConfig {
    cardStyle?: ThemeCardStyle;
    navStyle?: ThemeNavStyle;
    sidebarStyle?: ThemeSidebarStyle;
    buttonStyle?: ThemeButtonStyle;
    density?: ThemeDensity;
    shadow?: ThemeShadowPreset;
    motion?: ThemeMotionPreset;
  }

  export interface PluginThemeBackdropConfig {
    type: ThemeBackdropType;
    colorA?: string;
    colorB?: string;
    opacity?: number;
    angle?: number;
    scale?: number;
  }

  export interface PluginThemeFontDeclaration {
    family: string;
    file: string;
    weight?: string;
    style?: 'normal' | 'italic';
  }

  export interface PluginThemeTypographyConfig {
    display?: string;
    sans?: string;
    mono?: string;
  }

  export interface PluginThemePreset {
    id: string;
    name: string;
    beschreibung?: string;
    schemaVersion?: 1 | 2;
    colorScheme: 'dark' | 'light';
    tokens: Partial<Record<SidelineCssToken, string>>;
    overrideTeamAccent?: boolean;
    style?: PluginThemeStyleConfig;
    backdrop?: PluginThemeBackdropConfig;
    typography?: PluginThemeTypographyConfig;
    fonts?: PluginThemeFontDeclaration[];
  }

  export type PluginIconName =
    | 'film'
    | 'book-open'
    | 'clipboard-check'
    | 'layers'
    | 'puzzle'
    | 'users'
    | 'hard-drive'
    | 'mail'
    | 'store'
    | 'git-branch'
    | 'shield'
    | 'calendar'
    | 'bar-chart-3'
    | 'activity'
    | 'share-2'
    | 'clock'
    | 'file-text'
    | 'globe'
    | 'palette';

  export type StandardPluginPermission =
    | 'db:plugin-schema'
    | 'storage:user-rw'
    | 'storage:space-rw'
    | 'notifications:send'
    | 'notifications:channel'
    | 'share:public-links'
    | 'grants:manage'
    | 'metrics:emit'
    | 'theme:presets'
    | 'ui:home-widget'
    | 'ui:profile-tab'
    | 'ui:entity-slot'
    | 'ui:account-panel'
    | 'ui:space-panel'
    | 'ui:system-panel';

  export type PrivilegiertePluginPermission =
    | 'storage:provider'
    | 'storage:driver'
    | 'core:org-manage'
    | 'core:users-manage'
    | 'core:plugins-manage'
    | 'core:storage-quota-manage'
    | 'core:storage-nodes-manage'
    | 'core:analytics-read'
    | 'core:space-lock'
    | 'public:routes'
    | 'dev:git-install';

  export type PluginPermission = StandardPluginPermission | PrivilegiertePluginPermission;

  export type PluginSurfaceTyp = 'app' | 'headless' | 'system';

  export interface PluginSidebarItem {
    id: string;
    label: string;
    routeSegment: string;
    requiredRoles?: SpaceRolle[];
    badgeKey?: string;
  }

  export interface PluginSidebarGroup {
    id: string;
    label: string;
    items: PluginSidebarItem[];
  }

  export interface PluginSettingsPanelDef {
    id: string;
    target: SettingsPanelZiel;
    group: string;
    label: string;
    labelEn?: string;
    routeSegment: string;
    requiredRoles?: SpaceRolle[];
  }

  export type PluginNavigationLayout = 'standard' | 'wide';

  export interface PluginHomeWidgetDef {
    id: string;
    title: string;
    description?: string;
    scopes: ScopeTyp[];
    size?: 'sm' | 'md' | 'lg';
    order?: number;
    routeSegment?: string;
  }

  export interface PluginProfileTabDef {
    id: string;
    label: string;
    routeSegment: string;
    order?: number;
    requiresPublicProfile?: boolean;
  }

  export interface PluginEntitySlotDef {
    id: string;
    targetEntityType: string;
    label: string;
    labelEn?: string;
    order?: number;
    placement?: 'tab' | 'card';
  }

  export interface PluginEntityRouteDef {
    entityType: string;
    routeTemplate: string;
  }

  export interface PluginPublicRouteDef {
    pathPrefix: string;
    label?: string;
    allowUnauthenticatedApi?: boolean;
  }

  export interface PluginGuestRouteDef {
    enabled: boolean;
    label?: string;
  }

  export interface PluginNavigationManifest {
    surface: PluginSurfaceTyp;
    scopes: PluginScopeEbene[];
    section?: PluginNavigationSection;
    order?: number;
    sidebarGroups?: PluginSidebarGroup[];
    settingsPanels?: PluginSettingsPanelDef[];
    defaultSidebarCollapsed?: boolean;
    layout?: PluginNavigationLayout;
  }

  export interface PluginManifest {
    id: PluginId;
    name: string;
    kurzbeschreibung: string;
    version: string;
    sdkVersion: PluginSdkVersion;
    minCoreVersion: string;
    catalogCategory: PluginCatalogCategory;
    icon: PluginIconName;
    permissions: PluginPermission[];
    navigation: PluginNavigationManifest;
    storagePrefix?: string;
    repositoryUrl?: string;
    author?: string;
    themes?: PluginThemePreset[];
    widgets?: PluginHomeWidgetDef[];
    profileTabs?: PluginProfileTabDef[];
    entitySlots?: PluginEntitySlotDef[];
    entityRoutes?: PluginEntityRouteDef[];
    publicRoutes?: PluginPublicRouteDef[];
    guestRoute?: PluginGuestRouteDef;
  }

  export interface RenderEntitySlotsOptions {
    entityType: string;
    entityUri: string;
    entityMeta?: Record<string, unknown>;
    placement?: 'tab' | 'card';
  }

  export interface PluginLaufzeitKontext {
    pluginId: PluginId;
    activeScope: ActiveScope;
    space: SpaceKontext | null;
    spaceBreadcrumbs: SpaceBreadcrumbEintrag[];
    effectiveRole: SpaceRolle | null;
    isReadOnly: boolean;
    lockInfo: SpaceLockInfo | null;
    user: BenutzerKonto;
    userTags: string[];
    memberSpaces: readonly MemberSpaceSummary[];
    activeView: string;
    navigateToView: (routeSegment: string) => void;
    navigateToUri?: (sidelineUri: string) => boolean;
    renderEntitySlots?: (options: RenderEntitySlotsOptions) => ReactNode;
    locale: UnterstuetzteSprache;
    apiBaseUrl: string;
    apiFetch: (subPfad: string, init?: RequestInit) => Promise<Response>;
  }

  export interface PluginAnsichtProps {
    ctx: PluginLaufzeitKontext;
  }

  export interface PluginSettingsPanelProps {
    panelId: string;
    target: SettingsPanelZiel;
    space: SpaceKontext | null;
    user: BenutzerKonto;
    locale: UnterstuetzteSprache;
    apiFetch: (subPfad: string, init?: RequestInit) => Promise<Response>;
    onContextRefresh: () => Promise<void>;
  }

  export interface SidelinePlugin {
    manifest: PluginManifest;
    HauptAnsicht?: ComponentType<PluginAnsichtProps>;
    OeffentlicheAnsicht?: ComponentType<{ token: string; locale: UnterstuetzteSprache }>;
    SettingsPanel?: ComponentType<PluginSettingsPanelProps>;
  }

  export interface PluginSqlMigration {
    name: string;
    sql: string;
  }

  export interface PluginDbScope {
    readonly schemaName: string;
    query<T = Record<string, unknown>>(
      sql: string,
      params?: unknown[]
    ): Promise<{ rows: T[]; rowCount: number }>;
  }

  export interface PluginBackendAnfrage {
    method: string;
    path: string;
    scope: 'user' | 'space' | 'system';
    params: Record<string, string>;
    query: Record<string, unknown>;
    body: unknown;
  }

  export interface PluginBackendAntwort {
    status: number;
    body: unknown;
  }

  export interface PluginMetricsScope {
    increment(metricKey: string, amount?: number): Promise<void>;
  }

  export interface PluginBackendKontext {
    pluginId: PluginId;
    manifest: PluginManifest;
    db: PluginDbScope;
    metrics?: PluginMetricsScope;
    user: BenutzerKonto;
    locale: UnterstuetzteSprache;
    activeScope: ActiveScope;
    space: SpaceKontext | null;
    spaceBreadcrumbs: SpaceBreadcrumbEintrag[];
    effectiveRole: SpaceRolle | null;
    isReadOnly: boolean;
    lockInfo: SpaceLockInfo | null;
    userTags: string[];
    memberSpaces: readonly MemberSpaceSummary[];
    hasPermission(permission: PluginPermission): boolean;
    hasApprovedCapability(capability: PrivilegiertePluginPermission): boolean;
  }

  export interface PluginPublicKontext {
    pluginId: PluginId;
    manifest: PluginManifest;
    isPublicRoute?: boolean;
    isGuestRoute?: boolean;
    guestToken?: string;
    viewer?: BenutzerKonto | null;
  }

  export interface SidelineBackendPlugin {
    manifest: PluginManifest;
    migrations?: readonly PluginSqlMigration[];
    listThemePresets?: (ctx: {
      pluginId: PluginId;
      manifest: PluginManifest;
      db: PluginDbScope;
    }) => Promise<readonly PluginThemePreset[]>;
    handleRequest?: (
      req: PluginBackendAnfrage,
      ctx: PluginBackendKontext
    ) => Promise<PluginBackendAntwort>;
    handlePublicRequest?: (
      req: Omit<PluginBackendAnfrage, 'params' | 'scope'>,
      db: PluginDbScope,
      publicCtx: PluginPublicKontext
    ) => Promise<PluginBackendAntwort>;
  }

  export function definierePlugin(plugin: SidelinePlugin): SidelinePlugin;
  export function definiereBackendPlugin(plugin: SidelineBackendPlugin): SidelineBackendPlugin;
}
