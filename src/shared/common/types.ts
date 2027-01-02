import type { ContentFrame } from './contentFrame'
import type { HideablePartName, SidebarBlockName } from './themeLayout'
import type { LanguageSetting, Locale } from './i18n'

export type TabKind = 'essential' | 'pinned' | 'regular'

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface Profile {
  id: string
  name: string
  emoji: string
  color: string
  createdAt: number
}

export interface Space {
  id: string
  name: string
  emoji: string
  defaultProfileId: string
}

export interface Folder {
  id: string
  spaceId: string
  name: string
  collapsed: boolean
  order: number
  parentId: string | null
}

export interface Placement {
  kind: TabKind
  spaceId: string | null
  folderId: string | null
  order: number
  private?: boolean
}

export interface SpacesImportSpace {
  name: string
  emoji: string
  defaultProfileId: string
}

export interface SpacesImportFolder {
  name: string
  collapsed: boolean
  space: number
  parent: number | null
  order: number
}


export interface SpacesImportTab {
  profileId: string
  url: string
  title: string
  favicon: string
  pinnedUrl: string
  lastActiveAt: number
  kind: TabKind
  space: number | null
  folder: number | null
  rootOrder: number | null
  active: boolean
}

export interface SpacesImport {
  spaces: SpacesImportSpace[]
  folders: SpacesImportFolder[]
  tabs: SpacesImportTab[]
}

export interface HistoryEntry {
  url: string
  title: string
  pageState?: string
}

export interface TabHistory {
  entries: HistoryEntry[]
  index: number
}

export interface TabRecord {
  id: string
  profileId: string
  returnProfileId?: string
  previewOf?: string
  url: string
  title: string
  favicon: string
  pinnedUrl: string
  pinnedFavicon: string
  history: TabHistory | null
  lastActiveAt: number
}

export interface TabRuntimeError {
  code: number
  description: string
  url: string
}

export interface TabRuntime {
  loaded: boolean
  loading: boolean
  navigating: boolean
  navigationStartedAt: number
  navigationEndedAt: number | null
  interrupted: boolean
  error: TabRuntimeError | null
  canGoBack: boolean
  canGoForward: boolean
  audible: boolean
  crashed: boolean
  faviconPending: boolean
  liveFavicon: string
}

export interface TabView {
  record: TabRecord
  runtime: TabRuntime
  placement: Placement | null
  inOtherWindow?: boolean
}

export type DownloadState = 'progressing' | 'paused' | 'completed' | 'cancelled' | 'interrupted'

export interface DownloadItemView {
  id: string
  profileId: string
  url: string
  filename: string
  path: string
  state: DownloadState
  receivedBytes: number
  totalBytes: number
  startedAt: number
  endedAt: number | null
  icon?: string
}

export type DownloadPrompt = 'confirm' | 'saveAs' | 'never'

export type TabLayout = 'sidebar' | 'top'

export interface Settings {
  language: LanguageSetting
  searchEngine: string
  customSearchUrl: string
  downloadDir: string
  downloadPrompt: DownloadPrompt
  sidebarWidth: number
  sidebarVisible: boolean
  suggestionsEnabled: boolean
  statisticsEnabled: boolean
  historyEnabled: boolean
  essentialsSiteColors?: boolean
  launchGlow?: boolean
  tabLayout?: TabLayout
  framedContent?: boolean
  sharedWindowTabs?: boolean
}

export type StatsRange = 'today' | 'week' | 'month'

export interface StatsSite {
  host: string
  favicon: string
  ms: number
  visits: number
}

export interface StatsDay {
  date: string
  ms: number
}

export interface StatsSummary {
  totalMs: number
  sites: number
  visits: number
  days: StatsDay[]
  top: StatsSite[]
}

export interface PanelState {
  url: string
  profileId: string | null
  width: number
  open: boolean
}

export type ExtensionProfileState = 'on' | 'off' | 'error'

export interface StoreInstallResult {
  status: 'installed' | 'already-installed' | 'in-progress' | 'failed'
  error?: string
}

export interface ExtensionUpdateEntry {
  id: string
  name: string
  fromVersion: string
  toVersion: string
  failedProfiles: string[]
}

export interface ExtensionUpdateFailure {
  id: string
  name: string
  error: string
}

export interface ExtensionUpdateResult {
  checked: number
  upToDate: number
  updated: ExtensionUpdateEntry[]
  failed: ExtensionUpdateFailure[]
}

export interface ExtensionInfo {
  id: string
  name: string
  version: string
  source: 'store' | 'folder'
  path: string
  available: boolean
  hasOptions: boolean
  profiles: Record<string, ExtensionProfileState>
}

export interface MemoryTabUsage {
  tabIds: string[]
  title: string
  favicon: string
  bytes: number
  tabCount: number
  active: boolean
  audible: boolean
}

export interface MemorySnapshot {
  totalBytes: number
  loadedTabs: number
  inactiveTabs: number
  tabsBytes: number
  browserBytes: number
  tabs: MemoryTabUsage[]
}

export interface MediaInfo {
  title: string
  artist: string
  artwork: string
  playing: boolean
  hasVideo: boolean
  canPlayPause: boolean
  canPrev: boolean
  canNext: boolean
}

export interface MediaBarView extends MediaInfo {
  tabId: string
  favicon: string
  muted: boolean
}

export interface FindView {
  open: boolean
  query: string
  matches: number
  activeMatch: number
}

export interface WebAuthnAccountView {
  credentialId: string
  displayName: string
  name: string
}

export interface WebAuthnAccountPrompt {
  id: string
  relyingPartyId: string
  accounts: WebAuthnAccountView[]
}

export type WebAuthnMode = 'native' | 'touchID' | 'off'

export interface WebAuthnView {
  mode: WebAuthnMode
  prompt: WebAuthnAccountPrompt | null
}

export type SyncStatus = 'disabled' | 'idle' | 'syncing' | 'success' | 'error' | 'conflict'

export interface SyncAccountView {
  name: string
  email: string
  picture: string
}

export interface SyncView {
  configured: boolean
  signedIn: boolean
  account: SyncAccountView | null
  enabled: boolean
  status: SyncStatus
  errorMessage: string | null
  lastSyncAt: number | null
  lastSyncDeviceName: string | null
  pendingRestart: boolean
  encryptionReady: boolean
  secureStorage: boolean
  legacyRemote: boolean
}

export type LicenseStatus = 'not_activated' | 'trial' | 'trial_expired' | 'active' | 'needs_connection' | 'revoked'

export interface LicenseView {
  status: LicenseStatus
  unlocked: boolean
  keyTail: string | null
  email: string | null
  productId: string | null
  deviceName: string
  activatedAt: number | null
  verifiedAt: number | null
  offlineDays: number
  trialStartedAt: number | null
  trialEndsAt: number | null
  trialDaysLeft: number | null
  purchaseUrl: string
  errorMessage: string | null
}

export type UpdaterCapability = 'ready' | 'dev_build' | 'self_built'

export type UpdaterStatus =
  | 'idle'
  | 'checking'
  | 'up_to_date'
  | 'available'
  | 'incompatible_os'
  | 'error'

export interface UpdaterReleaseView {
  version: string
  releasedAt: string
  minMacOS: string
  minWindows?: string
  minLinux?: string
  notes: string[]
  notesUrl: string | null
  downloadPageUrl: string | null
}

export interface UpdaterView {
  capability: UpdaterCapability
  status: UpdaterStatus
  currentVersion: string
  autoCheck: boolean
  release: UpdaterReleaseView | null
  lastCheckedAt: number | null
  skippedVersion: string | null
  dismissedVersion: string | null
  errorMessage: string | null
}

export interface OnboardingView {
  status: 'pending' | 'completed' | 'skipped' | 'preexisting'
  open: boolean
}

export interface LinkPreviewView {
  previewTabId: string | null
  parentTabId: string | null
  card: Rect | null
  opening: boolean
}

export interface NewTabState {
  open: boolean
  mode: 'new' | 'edit' | 'pinned'
  url: string
  requestId: number
  private: boolean
  tabId: string | null
}

export interface DrmBrowserOption {
  id: string
  name: string
}

export interface DrmView {
  browsers: DrmBrowserOption[]
  restartRequired: boolean
}

export type SiteSettingChoice = 'ask' | 'allow' | 'block'

export type SiteSettingValue = boolean | SiteSettingChoice

export interface SiteSettingOptionView {
  value: SiteSettingChoice
  label: string
}

export interface SiteSettingRowView {
  id: string
  title: string
  note?: string
  kind: 'switch' | 'choice' | 'action'
  value?: SiteSettingValue
  options?: SiteSettingOptionView[]
  actionLabel?: string
}

export interface SiteSettingSectionView {
  id: string
  title: string
  note?: string
  rows: SiteSettingRowView[]
}

export interface SiteSettingsView {
  tabId: string
  site: string
  origin: string
  profileId: string
  privateProfile: boolean
  sections: SiteSettingSectionView[]
}

export interface ScreenSharePickerView {
  audioRequested: boolean
}

export interface KeybindingError {
  commandId: string | null
  key: string | null
  message: string
}

export interface KeybindingCommandView {
  id: string
  title: string
  category: string
  keys: string[]
  defaultKeys: string[]
  overridden: boolean
  disabled: boolean
  conflicts: string[]
}

export interface KeybindingsView {
  commands: KeybindingCommandView[]
  errors: KeybindingError[]
  capturing: boolean
  filePath: string
}

export interface AppearanceState {
  dark: boolean
  colors: Record<string, string>
}

export type ThemeAppearance = 'system' | 'light' | 'dark'
export type ThemeMode = 'system' | 'light' | 'dark'
export type ThemeSlot = 'light' | 'dark'
export type ThemeSlotStatus = 'ok' | 'missing' | 'unsupported'
export type ThemeSource = 'system' | 'builtin' | 'user'
export type ThemeStatus = 'ok' | 'warning' | 'error'

export interface WindowMaterial {
  vibrancy: boolean
  material?: string
  backgroundColor: string
}

export type SidebarPosition = 'left' | 'right'
export type ThemeDensity = 'comfortable' | 'compact'

export interface ThemeLayoutView {
  sidebarPosition: SidebarPosition
  density: ThemeDensity
  sidebarOrder: SidebarBlockName[]
  hiddenParts: HideablePartName[]
}

export interface ThemeSwatches {
  light: string[]
  dark: string[]
}

export interface ThemePreviewPalette {
  sidebar: string
  page: string
  surface: string
  label: string
  label2: string
  accent: string
  fill1: string
  fill2: string
  separator: string
  radiusSm: string
  radiusMd: string
  fontSans: string
  essentialRadius: string
  essentialBorder: string
  essentialAvatarBg: string
}

export interface ThemePreview {
  light?: ThemePreviewPalette
  dark?: ThemePreviewPalette
}

export interface ThemeSummary {
  id: string
  name: string
  source: ThemeSource
  appearance: ThemeAppearance
  supports: ThemeSlot[]
  status: ThemeStatus
  issues: string[]
  swatches: ThemeSwatches
  preview: ThemePreview
  hasCss: boolean
  fileName?: string
}

export interface ThemeCssRecipe {
  title: string
  css: string
}

export type ThemeImportConflictMode = 'ask' | 'replace' | 'keepBoth'

export interface ThemeImportInvalid {
  status: 'invalid'
  issues: string[]
}

export interface ThemeImportConflict {
  status: 'conflict'
  id: string
  name: string
  fileName: string
}

export interface ThemeImportAdded {
  status: 'added'
  id: string
  name: string
  fileName: string
  replaced: boolean
  warnings: string[]
  hasCss: boolean
  supports: ThemeSlot[]
}

export type ThemeImportResult = ThemeImportInvalid | ThemeImportConflict | ThemeImportAdded

export type ThemeLinkErrorKind = 'offline' | 'not-found' | 'unsupported'

// A theme chosen from the gallery with a pola://themes/<id> link, waiting for the user's confirmation.
export type ThemeLinkView =
  | { status: 'loading'; id: string }
  | { status: 'error'; id: string; kind: ThemeLinkErrorKind }
  | {
      status: 'ready'
      id: string
      name: string
      author: string | null
      builtin: boolean
      installed: boolean
      conflictFile: string | null
      hasCss: boolean
      warnings: string[]
      summary: ThemeSummary
    }

export interface ThemesViewState {
  link: ThemeLinkView | null
  mode: ThemeMode
  slot: ThemeSlot
  lightId: string
  darkId: string
  lightStatus: ThemeSlotStatus
  darkStatus: ThemeSlotStatus
  resolvedId: string
  revision: number
  dir: string
  customCss: boolean
  themes: ThemeSummary[]
  vars: Record<string, string>
  icons: Record<string, string>
  layout: ThemeLayoutView
  css: string
}

export interface PasswordMenuItemView {
  id: string
  label: string
  detail: string
  kind: 'entry' | 'generate' | 'search'
}

export interface PasswordsMenuView {
  items: PasswordMenuItemView[]
  selected: number
}

export interface PasswordsPromptView {
  id: number
  variant: 'save' | 'update'
  site: string
  username: string
}

export interface PasswordsPanelEntryView {
  id: string
  site: string
  username: string
  siteMatch: boolean
  fillable: boolean
}

export interface PasswordsPanelView {
  site: string
  entries: PasswordsPanelEntryView[]
}

export type PasswordsOverlayView =
  | { kind: 'menu'; menu: PasswordsMenuView }
  | { kind: 'prompt'; prompt: PasswordsPromptView }
  | { kind: 'panel'; panel: PasswordsPanelView }

export interface PasswordsView {
  enabled: boolean
  supported: boolean
  revision: number
  addSite?: string | null
}

// Unread badge on a tab icon. `count: null` is the dot (a site asked for a badge without a number).
export interface TabBadgeView {
  count: number | null
}

export interface ReaderView {
  available: boolean
  open: boolean
}

export interface TabSpanelAnchor {
  x: number
  y: number
  width: number
  height: number
}

export interface TabSpanelView {
  open: boolean
  spaceId: string
  anchor: TabSpanelAnchor | null
}

export interface ViewState {
  ready: boolean
  locale: Locale
  appearance?: AppearanceState
  themes?: ThemesViewState
  profiles: Profile[]
  siteProfiles: Record<string, string>
  spaces: Space[]
  folders: Folder[]
  tabs: Record<string, TabView>
  placements: Record<string, Placement>
  activeSpaceId: string
  activeTabIdBySpace: Record<string, string | null>
  activeTabId: string | null
  panelTabId: string | null
  activeProfileId: string
  activeWebContentsId: number | null
  settings: Settings
  contentFrame: ContentFrame
  homeDir: string
  panel: PanelState
  downloads: DownloadItemView[]
  keybindings: KeybindingsView
  extensions: ExtensionInfo[]
  mediaBar: MediaBarView | null
  mutedTabs: Record<string, boolean>
  tabBadges: Record<string, TabBadgeView>
  htmlFullScreen: boolean
  windowCount: number
  windowChromeTop?: number
  nativeBackdrop?: boolean
  sidebarShown: boolean
  sidebarPeek: boolean
  sidebarAnimating: boolean
  panelAnimating: boolean
  find: FindView
  reader?: ReaderView
  webauthn: WebAuthnView
  drm?: DrmView
  siteSettings?: SiteSettingsView | null
  screenSharePicker?: ScreenSharePickerView | null
  newTab: NewTabState
  linkPreview: LinkPreviewView
  passwords?: PasswordsView
  passwordsOverlay?: PasswordsOverlayView | null
  settingsSection?: string
  settingsSectionRequest?: number
  onboarding?: OnboardingView
  sync?: SyncView
  license?: LicenseView
  updater?: UpdaterView
  tabSpanel?: TabSpanelView
  version: string
}

export interface CommandResult {
  ok: boolean
  result?: unknown
  error?: string
}

export interface UiEvent {
  type: string
  [key: string]: unknown
}

export interface LayoutFrameEvent extends UiEvent {
  type: 'layout-frame'
  sidebarWidth: number
  targetSidebarWidth: number
  sidebarProgress: number
  sidebarAnimating: boolean
  sidebarClosing: boolean
  rightWidth: number
  targetRightWidth: number
  rightProgress: number
  rightAnimating: boolean
  rightClosing: boolean
  tabLeft: number
  tabRight: number
  tabTop: number
  tabBottom: number
  panelRight: number
  panelGap: number
  resizerLine: number
  sidebarInset: number
  gutter: number
  contentRadius: number
  divider: number
}

export type TabDropZone = 'main' | 'panel'

export type TabDropPanelMode = 'open' | 'closed'

export interface TabDragEvent extends UiEvent {
  type: 'tab-drag'
  active: boolean
  tabId: string | null
  main: Rect | null
  panel: Rect | null
  panelMode: TabDropPanelMode
}
