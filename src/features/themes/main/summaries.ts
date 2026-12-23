import type { ThemeSlot, ThemeStatus, ThemeSummary, ThemeSwatches } from '@/shared/common/types'

import type { ParsedTheme } from './parse'
import { previewForTheme } from './preview'
import { resolveTheme, supportsSlot, swatchesFor } from './resolve'
import { SYSTEM_THEME_ID } from './tokens'

function sourceOf(id: string, builtinIds: Set<string>): 'system' | 'builtin' | 'user' {
  if (id === SYSTEM_THEME_ID) {
    return 'system'
  }
  if (builtinIds.has(id)) {
    return 'builtin'
  }
  return 'user'
}

function supportsOf(theme: ParsedTheme): ThemeSlot[] {
  const supports: ThemeSlot[] = []
  if (supportsSlot(theme, 'light')) {
    supports.push('light')
  }
  if (supportsSlot(theme, 'dark')) {
    supports.push('dark')
  }
  return supports
}

function issuesWithResolved(theme: ParsedTheme, supports: ThemeSlot[]): string[] {
  const issues: string[] = [...theme.issues]
  for (const slot of supports) {
    let dark = false
    if (slot === 'dark') {
      dark = true
    }
    const resolved = resolveTheme(theme, dark)
    for (const issue of resolved.issues) {
      if (!issues.includes(issue)) {
        issues.push(issue)
      }
    }
  }
  return issues
}

export function buildSummaries(
  themes: ParsedTheme[],
  builtinIds: Set<string>,
  userFileNames: Map<string, string>
): ThemeSummary[] {
  const result: ThemeSummary[] = []
  for (const theme of themes) {
    const supports = supportsOf(theme)
    const issues = issuesWithResolved(theme, supports)
    let status: ThemeStatus = 'ok'
    if (theme.status === 'error') {
      status = 'error'
    } else if (issues.length > 0) {
      status = 'warning'
    }
    const swatches: ThemeSwatches = {
      light: swatchesFor(theme, false),
      dark: swatchesFor(theme, true)
    }
    const fileName = userFileNames.get(theme.id)
    const summary: ThemeSummary = {
      id: theme.id,
      name: theme.name,
      source: sourceOf(theme.id, builtinIds),
      appearance: theme.appearance,
      supports,
      status,
      issues,
      swatches,
      preview: previewForTheme(theme),
      hasCss: theme.css.trim() !== ''
    }
    if (fileName !== undefined) {
      summary.fileName = fileName
    }
    result.push(summary)
  }
  return result
}
