import type { ThemeMode, ThemeSlot, ThemeSlotStatus } from '@/shared/common/types'

import { SYSTEM_THEME } from './builtins'
import type { ParsedTheme } from './parse'
import { supportsSlot } from './resolve'
import { REMOVED_BUILTIN_THEME_IDS, RETIRED_THEME_IDS, SYSTEM_THEME_ID } from './tokens'

export interface SlotPick {
  theme: ParsedTheme
  status: ThemeSlotStatus
}

export interface ThemesSlice {
  mode: ThemeMode
  lightId: string
  darkId: string
  legacyId?: string
  customCss?: boolean
  restoreMode?: ThemeMode
}

export interface ModeSelection {
  mode: ThemeMode
  restoreMode?: ThemeMode
}

// Picks the appearance mode after a theme is chosen without an explicit slot.
// A theme that covers both modes restores the mode the user had before a forced switch.
// A theme that covers only the other mode forces that mode, remembering the previous one.
export function modeAfterSelection(current: ModeSelection, slot: ThemeSlot, supports: ThemeSlot[]): ModeSelection {
  if (supports.includes('light') && supports.includes('dark')) {
    return { mode: current.restoreMode ?? current.mode }
  }
  if (supports.length === 0 || supports.includes(slot)) {
    return current
  }
  return { mode: supports[0], restoreMode: current.restoreMode ?? current.mode }
}

export interface ThemeSelection extends ModeSelection {
  lightId: string
  darkId: string
}

function idAfterRemoval(current: string, removed: string): string {
  if (current === removed) {
    return SYSTEM_THEME_ID
  }
  return current
}

export function selectionAfterRemoval(current: ThemeSelection, id: string): ThemeSelection {
  const next: ThemeSelection = {
    mode: current.mode,
    lightId: idAfterRemoval(current.lightId, id),
    darkId: idAfterRemoval(current.darkId, id)
  }
  if (current.restoreMode === undefined) {
    return next
  }
  const forcedByRemoved = (current.mode === 'light' && current.lightId === id) || (current.mode === 'dark' && current.darkId === id)
  if (forcedByRemoved) {
    next.mode = current.restoreMode
  } else {
    next.restoreMode = current.restoreMode
  }
  return next
}

export const DEFAULT_THEME_ID = SYSTEM_THEME_ID

export const DEFAULT_THEMES_SLICE: ThemesSlice = {
  mode: 'system',
  lightId: DEFAULT_THEME_ID,
  darkId: DEFAULT_THEME_ID
}

export function currentThemeId(id: string, userThemeIds: ReadonlySet<string> = new Set()): string {
  if (Object.hasOwn(RETIRED_THEME_IDS, id)) {
    return RETIRED_THEME_IDS[id]
  }
  if (Object.hasOwn(REMOVED_BUILTIN_THEME_IDS, id) && !userThemeIds.has(id)) {
    return REMOVED_BUILTIN_THEME_IDS[id]
  }
  return id
}

export interface LegacySelection {
  mode: ThemeMode
  lightId: string
  darkId: string
}

export function pickSlotTheme(
  id: string,
  slot: ThemeSlot,
  find: (id: string) => ParsedTheme | null,
  cache: Map<string, ParsedTheme>
): SlotPick {
  if (id === SYSTEM_THEME_ID) {
    return { theme: SYSTEM_THEME, status: 'ok' }
  }
  const listed = find(id)
  if (!listed) {
    return { theme: SYSTEM_THEME, status: 'missing' }
  }
  if (listed.status !== 'error') {
    if (supportsSlot(listed, slot)) {
      return { theme: listed, status: 'ok' }
    }
    return { theme: SYSTEM_THEME, status: 'unsupported' }
  }
  const cached = cache.get(id)
  if (cached) {
    if (supportsSlot(cached, slot)) {
      return { theme: cached, status: 'ok' }
    }
    return { theme: SYSTEM_THEME, status: 'unsupported' }
  }
  return { theme: SYSTEM_THEME, status: 'ok' }
}

export function legacySelection(id: string, theme: ParsedTheme | null): LegacySelection {
  if (id === SYSTEM_THEME_ID) {
    return { mode: 'system', lightId: SYSTEM_THEME_ID, darkId: SYSTEM_THEME_ID }
  }
  if (!theme || theme.status === 'error') {
    return { mode: 'system', lightId: id, darkId: id }
  }
  if (theme.appearance === 'light') {
    return { mode: 'light', lightId: id, darkId: SYSTEM_THEME_ID }
  }
  if (theme.appearance === 'dark') {
    return { mode: 'dark', lightId: SYSTEM_THEME_ID, darkId: id }
  }
  return { mode: 'system', lightId: id, darkId: id }
}

export function migrateThemesSlice(version: number, data: unknown): unknown {
  if (version !== 1) {
    return data
  }
  let legacyId = SYSTEM_THEME_ID
  if (data && typeof data === 'object') {
    const stored = data as { activeId?: unknown }
    if (typeof stored.activeId === 'string' && stored.activeId) {
      legacyId = stored.activeId
    }
  }
  return { mode: 'system', lightId: SYSTEM_THEME_ID, darkId: SYSTEM_THEME_ID, legacyId }
}
