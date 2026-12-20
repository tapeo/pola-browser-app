import { DEFAULT_SIDEBAR_ORDER, HIDEABLE_PART_NAMES, SIDEBAR_BLOCK_NAMES, createDefaultThemeLayoutValues } from '@/shared/common/themeLayout'
import type { HideablePartName, SidebarBlockName } from '@/shared/common/themeLayout'

import { isRecord } from './parse-values'
import { DENSITIES, SIDEBAR_POSITIONS } from './tokens'
import type { ThemeDensity, ThemeSidebarPosition } from './tokens'

export interface ThemeLayout {
  sidebarPosition: ThemeSidebarPosition
  density: ThemeDensity
  sidebarOrder: SidebarBlockName[]
  hiddenParts: HideablePartName[]
}

function parseSidebarOrder(raw: unknown, issues: string[]): SidebarBlockName[] {
  const order: SidebarBlockName[] = []
  if (raw === undefined) {
    return createDefaultThemeLayoutValues().sidebarOrder
  }
  if (!Array.isArray(raw)) {
    issues.push('layout.sidebar-order must be an array')
    return createDefaultThemeLayoutValues().sidebarOrder
  }
  for (const item of raw) {
    if (typeof item !== 'string' || !(SIDEBAR_BLOCK_NAMES as readonly string[]).includes(item)) {
      issues.push(`layout.sidebar-order has unknown block "${String(item)}"`)
      continue
    }
    if (order.includes(item as SidebarBlockName)) {
      issues.push(`layout.sidebar-order has duplicate block "${item}"`)
      continue
    }
    order.push(item as SidebarBlockName)
  }
  for (const block of DEFAULT_SIDEBAR_ORDER) {
    if (!order.includes(block)) {
      order.push(block)
    }
  }
  return order
}

function parseHiddenParts(raw: unknown, issues: string[]): HideablePartName[] {
  const hidden: HideablePartName[] = []
  if (raw === undefined) {
    return hidden
  }
  if (!Array.isArray(raw)) {
    issues.push('layout.hidden-parts must be an array')
    return hidden
  }
  for (const item of raw) {
    if (item === 'tab-list') {
      issues.push('layout.hidden-parts cannot hide "tab-list"')
      continue
    }
    if (typeof item !== 'string' || !(HIDEABLE_PART_NAMES as readonly string[]).includes(item)) {
      issues.push(`layout.hidden-parts has unknown part "${String(item)}"`)
      continue
    }
    if (hidden.includes(item as HideablePartName)) {
      issues.push(`layout.hidden-parts has duplicate part "${item}"`)
      continue
    }
    hidden.push(item as HideablePartName)
  }
  return hidden
}

export function parseLayout(raw: unknown, issues: string[]): ThemeLayout {
  const layout: ThemeLayout = { ...createDefaultThemeLayoutValues(), sidebarPosition: 'left', density: 'comfortable' }
  if (raw === undefined) {
    return layout
  }
  if (!isRecord(raw)) {
    issues.push('layout must be an object')
    return layout
  }
  for (const [key, value] of Object.entries(raw)) {
    if (key === 'sidebar-position') {
      if (typeof value === 'string' && (SIDEBAR_POSITIONS as readonly string[]).includes(value)) {
        layout.sidebarPosition = value as ThemeSidebarPosition
      } else {
        issues.push('layout.sidebar-position must be "left" or "right"')
      }
      continue
    }
    if (key === 'density') {
      if (typeof value === 'string' && (DENSITIES as readonly string[]).includes(value)) {
        layout.density = value as ThemeDensity
      } else {
        issues.push('layout.density must be "comfortable" or "compact"')
      }
      continue
    }
    if (key === 'sidebar-order') {
      layout.sidebarOrder = parseSidebarOrder(value, issues)
      continue
    }
    if (key === 'hidden-parts') {
      layout.hiddenParts = parseHiddenParts(value, issues)
      continue
    }
    issues.push(`unknown key "layout.${key}"`)
  }
  return layout
}

