import { describe, expect, it } from 'vitest'

import { SYSTEM_THEME, getBuiltinThemes } from './builtins'
import { buildSummaries } from './summaries'

describe('theme summaries', () => {
  it('marks themes with sanitized css', () => {
    const builtins = getBuiltinThemes()
    const builtinIds = new Set(builtins.map((theme) => theme.id))
    const summaries = buildSummaries([SYSTEM_THEME, ...builtins], builtinIds, new Map())
    const byId = new Map(summaries.map((summary) => [summary.id, summary]))
    expect(byId.get('system')?.hasCss).toBe(false)
    expect(byId.get('graphite')?.hasCss).toBe(false)
    expect(byId.get('gallery')?.hasCss).toBe(true)
    expect(byId.get('dossier')?.hasCss).toBe(true)
  })
})
