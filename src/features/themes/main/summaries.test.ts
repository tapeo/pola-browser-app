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
    expect(byId.get('dune')?.preview.light?.sidebar).toBe('#f0eee6')
    expect(byId.get('dune')?.preview.dark?.sidebar).toBe('#1f1e1d')
    expect(byId.get('dune')?.preview.light?.accent).toBe('#b5532f')
    expect(byId.get('dune')?.preview.dark?.accent).toBe('#d97757')
    expect(byId.get('dune')?.hasCss).toBe(true)
    expect(byId.get('glass')?.preview.light?.sidebar).toBe('#e8eaed')
    expect(byId.get('glass')?.preview.dark?.sidebar).toBe('#202124')
    expect(byId.get('glass')?.preview.light?.accent).toBe('#333539')
    expect(byId.get('glass')?.preview.dark?.accent).toBe('#e7e9eb')
    expect(byId.get('glass')?.hasCss).toBe(true)
  })
})
