import { describe, expect, it } from 'vitest'
import { createTabRecord, projectTabsForPersistence } from './state'

describe('tabs persistence projection', () => {
  it('keeps profile tabs and drops private tabs', () => {
    const normal = createTabRecord('t1', 'pr_1', 'https://example.test/a')
    const privateTab = createTabRecord('t2', 'private', 'https://example.test/private')
    const projected = projectTabsForPersistence({ tabs: { t1: normal, t2: privateTab } })
    expect(Object.keys(projected.tabs)).toEqual(['t1'])
    expect(projected.tabs.t1).toBe(normal)
  })
})
