import { describe, expect, it } from 'vitest'

import { PRIVATE_PROFILE_ID } from '@/shared/common/profiles'
import { SITE_ROUTE_WINDOW_MS, SiteRouting, type SiteRouteInput } from './site-routing'

function input(overrides: Partial<SiteRouteInput> = {}): SiteRouteInput {
  return {
    tabId: 'tb1',
    url: 'https://mail.example.com/inbox',
    currentUrl: 'https://news.example.org/',
    profileId: 'personal',
    ruleProfileId: 'work',
    ...overrides
  }
}

describe('SiteRouting', () => {
  it('routes a navigation to the profile of the rule', () => {
    expect(new SiteRouting().target(input())).toBe('work')
  })

  it('stays put without a rule, in the right profile and in private tabs', () => {
    const routing = new SiteRouting()
    expect(routing.target(input({ ruleProfileId: null }))).toBeNull()
    expect(routing.target(input({ profileId: 'work' }))).toBeNull()
    expect(routing.target(input({ profileId: PRIVATE_PROFILE_ID }))).toBeNull()
  })

  it('stays put while the page is already on the same site', () => {
    const routing = new SiteRouting()
    expect(routing.target(input({ currentUrl: 'https://www.mail.example.com/' }))).toBeNull()
  })

  it('keeps an exempted site in its tab, after visiting another one', () => {
    const routing = new SiteRouting()
    routing.exempt('tb1', 'https://mail.example.com/', 'personal', 'work')
    expect(routing.target(input({ currentUrl: 'https://login.example.net/' }))).toBeNull()
    expect(routing.target(input({ tabId: 'tb2' }))).toBe('work')
    routing.clearExemptions('tb1')
    expect(routing.target(input())).toBe('work')
  })

  it('keeps a manual choice through the redirects of its first load only', () => {
    const routing = new SiteRouting()
    routing.hold('tb1')
    expect(routing.target(input({ currentUrl: '' }))).toBeNull()
    routing.release('tb1')
    expect(routing.target(input({ currentUrl: 'https://login.example.net/' }))).toBeNull()
    expect(routing.target(input({ url: 'https://docs.example.com/' }))).toBe('work')
  })

  it('stops after two chained moves and starts again after the window', () => {
    let now = 1000
    const routing = new SiteRouting(() => now)
    routing.advance('tb1', 'tb2')
    expect(routing.target(input({ tabId: 'tb2' }))).toBe('work')
    routing.advance('tb2', 'tb3')
    expect(routing.target(input({ tabId: 'tb3' }))).toBeNull()
    expect(routing.target(input({ tabId: 'tb1' }))).toBe('work')
    now += SITE_ROUTE_WINDOW_MS + 1
    expect(routing.target(input({ tabId: 'tb3' }))).toBe('work')
  })

  it('passes the exemptions of a tab to the one it opens', () => {
    const routing = new SiteRouting()
    routing.exempt('tb1', 'https://mail.example.com/', 'personal', 'work')
    routing.exempt('tb2', 'https://docs.example.com/', 'personal', 'work')
    routing.inherit('tb1', 'tb2')
    expect(routing.target(input({ tabId: 'tb2' }))).toBeNull()
    expect(routing.target(input({ tabId: 'tb2', url: 'https://docs.example.com/' }))).toBeNull()
  })

  it('recognises the same address asked again, for as long as the page insists', () => {
    let now = 1000
    const routing = new SiteRouting(() => now)
    routing.send('tb1', 'https://mail.example.com/')
    expect(routing.repeated('tb1', 'https://mail.example.com/other')).toBeNull()
    expect(routing.repeated('tb1', 'https://mail.example.com/')?.toTabId).toBeNull()
    routing.advance('tb1', 'tb2')
    now += SITE_ROUTE_WINDOW_MS
    expect(routing.repeated('tb1', 'https://mail.example.com/')?.toTabId).toBe('tb2')
    now += SITE_ROUTE_WINDOW_MS
    expect(routing.repeated('tb1', 'https://mail.example.com/')).not.toBeNull()
    now += SITE_ROUTE_WINDOW_MS + 1
    expect(routing.repeated('tb1', 'https://mail.example.com/')).toBeNull()
  })

  it('forgets a removed tab', () => {
    const routing = new SiteRouting()
    routing.exempt('tb1', 'https://mail.example.com/', 'personal', 'work')
    routing.forget('tb1')
    expect(routing.target(input())).toBe('work')
  })
})
