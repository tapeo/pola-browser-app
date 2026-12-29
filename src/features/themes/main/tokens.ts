import { TOKEN_DEFINITIONS } from './token-registry'
import { isColorKind } from './token-types'
import type { TokenDefinition } from './token-types'

export type { TokenDefinition, TokenKind } from './token-types'
export { isColorKind } from './token-types'
export { TOKEN_DEFINITIONS }

export const COLOR_TOKENS: TokenDefinition[] = TOKEN_DEFINITIONS.filter((token) => isColorKind(token.kind))
export const METRIC_TOKENS: TokenDefinition[] = TOKEN_DEFINITIONS.filter((token) => !isColorKind(token.kind))

export const SYSTEM_THEME_ID = 'system'
export const BUILTIN_THEME_IDS = ['glass', 'haze', 'terminal-paper', 'high-contrast', 'dusk', 'dune']
export const RETIRED_THEME_IDS: Record<string, string> = {
  slack: 'haze',
  snapshot: 'system',
  'nier-automata': 'terminal-paper',
  'classic-blue': 'haze'
}
export const REMOVED_BUILTIN_THEME_IDS: Record<string, string> = {
  dossier: 'terminal-paper',
  risograph: 'terminal-paper',
  paper: 'terminal-paper',
  fjord: 'haze',
  plum: 'haze',
  blueprint: 'haze',
  graphite: 'system',
  gallery: 'system'
}
export const RESERVED_IDS = [SYSTEM_THEME_ID, ...BUILTIN_THEME_IDS, ...Object.keys(RETIRED_THEME_IDS)]
export const THEME_ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,47}$/

export const MAX_FILE_BYTES = 262144
export const MAX_THEME_FILES = 100
export const MAX_CSS_CHARS = 65536

export const FIXED_CSS_VARS: Record<string, string> = {
  'radius-capsule': '999px',
  'win-titlebar-height': '32px',
  'win-overlay-width': '138px'
}

export const REGION_NAMES = [
  'sidebar',
  'content',
  'frame',
  'settings-nav',
  'settings-content',
  'downloads-toolbar',
  'downloads-content',
  'downloads-footer',
  'tab-drop'
] as const

export type ThemeRegionName = (typeof REGION_NAMES)[number]

export const WINDOW_NAMES = ['sidebar', 'settings', 'downloads', 'newtab', 'loading-bar', 'link-preview', 'welcome', 'panel-resizer', 'tab-drop', 'drm', 'site-settings', 'passwords', 'tabspanel'] as const
export type ThemeWindowName = (typeof WINDOW_NAMES)[number]

export {
  PART_NAMES,
  PART_DEFINITIONS,
  PART_STATES,
  UNIVERSAL_PART_STATES,
  DATA_PART_STATES,
  PART_STATE_ORDER,
  PART_BORDER_STYLES,
  PART_STYLE_PROPERTIES,
  findPartDefinition,
  findPartStyleProperty,
  allowedStatesForPart,
  isThemePartName,
  stateSelectorSuffix
} from './part-registry'
export type {
  ThemePartName,
  ThemePartDefinition,
  ThemePartStateDefinition,
  ThemePartStateKey,
  ThemePartWindow,
  PartStyleProperty,
  PartStyleKind
} from './part-registry'
export { SIDEBAR_BLOCK_NAMES, DEFAULT_SIDEBAR_ORDER, HIDEABLE_PART_NAMES } from '@/shared/common/themeLayout'
export type { SidebarBlockName, HideablePartName } from '@/shared/common/themeLayout'

export const WINDOW_MATERIALS = [
  'sidebar',
  'under-window',
  'under-page',
  'header',
  'content',
  'menu',
  'popover',
  'hud',
  'tooltip',
  'sheet',
  'window',
  'fullscreen-ui',
  'titlebar',
  'selection'
] as const

export type ThemeWindowMaterial = (typeof WINDOW_MATERIALS)[number]

export const SIDEBAR_POSITIONS = ['left', 'right'] as const
export type ThemeSidebarPosition = (typeof SIDEBAR_POSITIONS)[number]

export const DENSITIES = ['comfortable', 'compact'] as const
export type ThemeDensity = (typeof DENSITIES)[number]

/** Metric defaults applied by the compact density before the theme metrics. */
export const COMPACT_METRICS: Record<string, number> = {
  'row-height': 24,
  'control-height': 20,
  'icon-button-size': 24,
  'icon-button-size-sm': 20,
  'icon-size': 14,
  'icon-size-sm': 12,
  'space-5': 8,
  'space-6': 10,
  'space-8': 12,
  'chip-height': 18,
  'essential-size': 36
}

function findInList(list: TokenDefinition[], name: string): TokenDefinition | undefined {
  for (const token of list) {
    if (token.name === name) {
      return token
    }
  }
  return undefined
}

export function findColorToken(name: string): TokenDefinition | undefined {
  return findInList(COLOR_TOKENS, name)
}

export function findMetricToken(name: string): TokenDefinition | undefined {
  return findInList(METRIC_TOKENS, name)
}

export function tokenDefault(token: TokenDefinition, dark: boolean): string | number {
  if (dark && token.darkDefault !== undefined) {
    return token.darkDefault
  }
  return token.default
}

