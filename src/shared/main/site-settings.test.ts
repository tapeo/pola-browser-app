import { describe, expect, it } from 'vitest'

import type { SiteSettingSectionView, SiteSettingValue } from '@/shared/common/types'

import { SiteSettingsRegistry, type SiteSettingsTarget } from './site-settings'

const target: SiteSettingsTarget = {
  tabId: 'tab_1',
  url: 'https://meet.google.com/abc',
  origin: 'https://meet.google.com',
  host: 'meet.google.com',
  profileId: 'pr_1',
  privateProfile: false
}

describe('SiteSettingsRegistry', () => {
  it('collects sections in registration order and skips missing sections', () => {
    const registry = new SiteSettingsRegistry()
    registry.register('first', {
      section: (): SiteSettingSectionView => ({ id: 'first', title: 'First', rows: [] })
    })
    registry.register('empty', {
      section: () => null
    })
    registry.register('second', {
      section: (input): SiteSettingSectionView => ({
        id: 'second',
        title: input.host,
        rows: [{ id: 'row', title: 'Row', kind: 'switch', value: false }]
      })
    })
    expect(registry.sections(target).map((section) => section.id)).toEqual(['first', 'second'])
    expect(registry.has('empty')).toBe(true)
    expect(() => registry.register('first', { section: () => null })).toThrow('Site settings provider already registered')
  })

  it('dispatches changes to the matching provider and rejects unknown ones', () => {
    const registry = new SiteSettingsRegistry()
    const changes: Array<{ optionId: string; value: SiteSettingValue }> = []
    registry.register('permissions', {
      section: () => null,
      change: (input, optionId, value) => {
        expect(input.origin).toBe('https://meet.google.com')
        changes.push({ optionId, value })
        return true
      }
    })
    expect(registry.change(target, 'permissions', 'camera', 'allow')).toBe(true)
    expect(registry.change(target, 'permissions', 'camera', 'block')).toBe(true)
    expect(registry.change(target, 'missing', 'camera', 'ask')).toBe(false)
    expect(registry.change(target, 'unknown-provider', 'camera', 'ask')).toBe(false)
    expect(changes).toEqual([
      { optionId: 'camera', value: 'allow' },
      { optionId: 'camera', value: 'block' }
    ])
  })
})
