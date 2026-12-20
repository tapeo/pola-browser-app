export const SIDEBAR_BLOCK_NAMES = ['nav-row', 'url-bar', 'essentials', 'tab-list', 'media-bar', 'download-bar', 'sidebar-footer'] as const
export type SidebarBlockName = (typeof SIDEBAR_BLOCK_NAMES)[number]

export const DEFAULT_SIDEBAR_ORDER: readonly SidebarBlockName[] = SIDEBAR_BLOCK_NAMES

export const HIDEABLE_PART_NAMES = ['nav-row', 'url-bar', 'essentials', 'media-bar', 'download-bar', 'sidebar-footer'] as const
export type HideablePartName = (typeof HIDEABLE_PART_NAMES)[number]

export interface ThemeLayoutValues {
  sidebarOrder: SidebarBlockName[]
  hiddenParts: HideablePartName[]
}

export function createDefaultThemeLayoutValues(): ThemeLayoutValues {
  return { sidebarOrder: [...DEFAULT_SIDEBAR_ORDER], hiddenParts: [] }
}
