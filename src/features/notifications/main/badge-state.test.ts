import { describe, expect, it } from 'vitest'
import {
  addNotification,
  applyApiBadge,
  applyTitle,
  clearNotifications,
  emptyBadgeState,
  expireTitleCount,
  resolveBadge,
  sameBadge,
  type BadgeState
} from './badge-state'

function withTitles(titles: string[], host = 'example.com'): BadgeState {
  let state = emptyBadgeState()
  for (const title of titles) {
    state = applyTitle(state, title, host).state
  }
  return state
}

describe('resolveBadge', () => {
  it('is empty by default', () => {
    expect(resolveBadge(emptyBadgeState())).toBeNull()
  })

  it('prefers the API number, then the title number, then the dot, then notifications', () => {
    let state = emptyBadgeState()
    state = addNotification(state, '')
    expect(resolveBadge(state)).toEqual({ count: 1 })
    state = applyApiBadge(state, { kind: 'set', count: null })
    expect(resolveBadge(state)).toEqual({ count: null })
    state = { ...state, titleCount: 4 }
    expect(resolveBadge(state)).toEqual({ count: 4 })
    state = applyApiBadge(state, { kind: 'set', count: 9 })
    expect(resolveBadge(state)).toEqual({ count: 9 })
  })

  it('clears the API badge', () => {
    let state = applyApiBadge(emptyBadgeState(), { kind: 'set', count: 5 })
    state = applyApiBadge(state, { kind: 'clear' })
    expect(resolveBadge(state)).toBeNull()
    state = applyApiBadge(state, { kind: 'set', count: null })
    state = applyApiBadge(state, { kind: 'clear' })
    expect(resolveBadge(state)).toBeNull()
    state = applyApiBadge(state, { kind: 'set', count: 0 })
    expect(resolveBadge(state)).toBeNull()
  })

  it('replaces a dot with a number and the other way round', () => {
    let state = applyApiBadge(emptyBadgeState(), { kind: 'set', count: null })
    state = applyApiBadge(state, { kind: 'set', count: 3 })
    expect(resolveBadge(state)).toEqual({ count: 3 })
    state = applyApiBadge(state, { kind: 'set', count: null })
    expect(resolveBadge(state)).toEqual({ count: null })
  })
})

describe('applyTitle', () => {
  it('ignores the first title of a page', () => {
    const state = withTitles(['(500) Days of Summer'])
    expect(resolveBadge(state)).toBeNull()
  })

  it('shows a count that appears after the first title', () => {
    const state = withTitles(['Chat', '(3) Chat'])
    expect(resolveBadge(state)).toEqual({ count: 3 })
  })

  it('shows a count carried by the first title only at the next change', () => {
    const state = withTitles(['(3) Chat', '(3) Chat'])
    expect(resolveBadge(state)).toEqual({ count: 3 })
  })

  it('asks to clear a vanished count after a delay and cancels when it comes back', () => {
    let state = withTitles(['Chat', '(3) Chat'])
    const gone = applyTitle(state, 'Chat', 'example.com')
    expect(gone.effect).toBe('schedule-clear')
    expect(resolveBadge(gone.state)).toEqual({ count: 3 })
    const back = applyTitle(gone.state, '(4) Chat', 'example.com')
    expect(back.effect).toBe('cancel-clear')
    expect(resolveBadge(back.state)).toEqual({ count: 4 })
    state = expireTitleCount(back.state)
    expect(resolveBadge(state)).toBeNull()
  })

  it('does nothing for plain titles without a count', () => {
    const state = withTitles(['Chat'])
    expect(applyTitle(state, 'Chat 2', 'example.com').effect).toBe('none')
  })

  it('reads the Gmail inbox format on Gmail only', () => {
    const title = 'Inbox (7) - me@example.com - Gmail'
    expect(resolveBadge(withTitles(['Gmail', title], 'mail.google.com'))).toEqual({ count: 7 })
    expect(resolveBadge(withTitles(['Gmail', title], 'example.com'))).toBeNull()
  })
})

describe('notifications', () => {
  it('counts each notification once per tag', () => {
    let state = emptyBadgeState()
    state = addNotification(state, 'a')
    state = addNotification(state, 'a')
    state = addNotification(state, 'b')
    state = addNotification(state, '')
    state = addNotification(state, '')
    expect(resolveBadge(state)).toEqual({ count: 4 })
  })

  it('only counts for sites without other sources', () => {
    let state = addNotification(emptyBadgeState(), '')
    state = { ...state, titleCount: 2 }
    expect(resolveBadge(state)).toEqual({ count: 2 })
  })

  it('clears', () => {
    const state = clearNotifications(addNotification(emptyBadgeState(), 'a'))
    expect(resolveBadge(state)).toBeNull()
    expect(state.notificationTags).toEqual([])
  })
})

describe('sameBadge', () => {
  it('compares badges', () => {
    expect(sameBadge(null, null)).toBe(true)
    expect(sameBadge({ count: 1 }, { count: 1 })).toBe(true)
    expect(sameBadge({ count: 1 }, { count: null })).toBe(false)
    expect(sameBadge({ count: 1 }, null)).toBe(false)
  })
})
