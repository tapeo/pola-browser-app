import { describe, expect, it } from 'vitest'

import { affectedTabs, type TabCandidate } from './selection'

function tab(tabId: string, overrides: Partial<TabCandidate> = {}): TabCandidate {
  return { tabId, profileId: 'p1', url: 'https://mail.google.com/', loaded: true, visible: false, ...overrides }
}

const candidates = [
  tab('shown', { visible: true }),
  tab('background'),
  tab('sibling', { url: 'https://docs.google.com/' }),
  tab('elsewhere', { url: 'https://example.com/' }),
  tab('unloaded', { loaded: false }),
  tab('other-profile', { profileId: 'p2' })
]

describe('affectedTabs', () => {
  it('unloads background tabs and reloads visible ones of the whole profile', () => {
    expect(affectedTabs(candidates, { profileId: 'p1', origin: null, site: null })).toEqual({
      unload: ['background', 'sibling', 'elsewhere'],
      reload: ['shown']
    })
  })

  it('keeps to the tabs of the site being cleared', () => {
    const scope = { profileId: 'p1', origin: 'https://mail.google.com', site: 'google.com' }
    expect(affectedTabs(candidates, scope)).toEqual({ unload: ['background', 'sibling'], reload: ['shown'] })
  })
})
