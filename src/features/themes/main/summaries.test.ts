import { describe, expect, it } from 'vitest'

import { SYSTEM_THEME, getBuiltinThemes } from './builtins'
import { SYSTEM_FALLBACK_LIGHT } from '@/shared/common/systemColors'

import { buildSummaries } from './summaries'

describe('theme summaries', () => {
  it('marks themes with sanitized css', () => {
    const builtins = getBuiltinThemes()
    const builtinIds = new Set(builtins.map((theme) => theme.id))
    const summaries = buildSummaries([SYSTEM_THEME, ...builtins], builtinIds, new Map())
    const byId = new Map(summaries.map((summary) => [summary.id, summary]))
    expect(byId.get('system')?.hasCss).toBe(false)
    expect(byId.get('terminal-paper')?.hasCss).toBe(false)
    expect(byId.get('haze')?.hasCss).toBe(true)
    expect(byId.get('high-contrast')?.hasCss).toBe(true)
    expect(byId.get('terminal-paper')?.preview.light?.sidebar).toBe('#ece4d3')
    expect(byId.get('terminal-paper')?.preview.dark?.sidebar).toBe('#181614')
    expect(byId.get('system')?.preview.light?.accent).toBe(SYSTEM_FALLBACK_LIGHT.accent)
    expect(byId.get('dusk')?.preview.light?.sidebar).toBe('#e9cdc2')
    expect(byId.get('dusk')?.preview.dark?.sidebar).toBe('#3a2024')
  })
})
