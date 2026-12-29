import { describe, expect, it } from 'vitest'

import {
  commitPageLoad,
  crashPageLoad,
  createPageLoadState,
  failPageLoad,
  finishPageLoad,
  loadingBarShownFor,
  loadingBarVisualFor,
  pageNavigating,
  pageViewVisible,
  startPageLoad
} from './page-loading'

describe('page loading state', () => {
  it('keeps a new page hidden until it commits', () => {
    let state = createPageLoadState()
    expect(pageViewVisible(state)).toBe(false)
    state = startPageLoad(state, 'https://example.com', 1000)
    expect(pageNavigating(state)).toBe(true)
    expect(pageViewVisible(state)).toBe(false)
    state = commitPageLoad(state, 'https://example.com', 1400)
    expect(pageViewVisible(state)).toBe(true)
    state = finishPageLoad(state, 2000)
    expect(pageNavigating(state)).toBe(false)
    expect(pageViewVisible(state)).toBe(true)
    expect(state.endedAt).toBe(2000)
  })

  it('keeps an already loaded page visible while the next one loads', () => {
    let state = commitPageLoad(createPageLoadState(), 'https://example.com', 1000)
    state = finishPageLoad(state, 1500)
    state = startPageLoad(state, 'https://example.com/next', 2000)
    expect(pageViewVisible(state)).toBe(true)
    expect(pageNavigating(state)).toBe(true)
    state = commitPageLoad(state, 'https://example.com/next', 2500)
    expect(state.startedAt).toBe(2000)
  })

  it('marks an interrupted load only when no page ever arrived', () => {
    const fresh = startPageLoad(createPageLoadState(), 'https://example.com', 1000)
    const interrupted = finishPageLoad(fresh, 1500)
    expect(interrupted.status).toBe('interrupted')
    expect(pageViewVisible(interrupted)).toBe(false)

    const loaded = finishPageLoad(commitPageLoad(createPageLoadState(), 'https://example.com', 1000), 1200)
    const again = finishPageLoad(startPageLoad(loaded, 'https://example.com/next', 2000), 2300)
    expect(again.status).toBe('done')
    expect(pageViewVisible(again)).toBe(true)
  })

  it('ends an error load or a crash and hides the page', () => {
    const failed = failPageLoad(startPageLoad(createPageLoadState(), 'https://example.com', 1000), -105, 'ERR_NAME_NOT_RESOLVED', 1200)
    expect(failed.status).toBe('error')
    expect(failed.errorCode).toBe(-105)
    expect(pageViewVisible(failed)).toBe(false)
    const crashed = crashPageLoad(commitPageLoad(createPageLoadState(), 'https://example.com', 1000), 1300)
    expect(crashed.status).toBe('crashed')
    expect(pageViewVisible(crashed)).toBe(false)
  })

  it('does not let did-stop-loading overwrite a finished state', () => {
    let state = commitPageLoad(createPageLoadState(), 'https://example.com', 1000)
    state = finishPageLoad(state, 2000)
    expect(finishPageLoad(state, 3000).endedAt).toBe(2000)
  })

  it('shows the loading bar after 150 ms and follows its phases', () => {
    const state = startPageLoad(createPageLoadState(), 'https://example.com', 1000)
    expect(loadingBarVisualFor(state, 1149, false)).toBeNull()
    expect(loadingBarShownFor(state, 1149)).toBe(false)
    expect(loadingBarShownFor(state, 1150)).toBe(true)
    expect(loadingBarVisualFor(state, 1150, false)?.phase).toBe('pulse')
    expect(loadingBarVisualFor(state, 3999, false)?.phase).toBe('pulse')
    expect(loadingBarVisualFor(state, 4000, false)?.phase).toBe('grow')
    expect(loadingBarVisualFor(state, 4150, false)?.phase).toBe('grow')
    expect(loadingBarVisualFor(state, 4500, false)?.phase).toBe('track')
  })

  it('plays the finish phase for 300 ms after the load ends', () => {
    let state = startPageLoad(createPageLoadState(), 'https://example.com', 1000)
    state = finishPageLoad(state, 2000)
    expect(loadingBarVisualFor(state, 2000, false)).toBeNull()
    expect(loadingBarVisualFor(state, 2000, true)?.phase).toBe('finish')
    expect(loadingBarVisualFor(state, 2299, true)?.elapsed).toBe(299)
    expect(loadingBarVisualFor(state, 2300, true)).toBeNull()
  })

  it('excludes about:blank from navigation and loading bar', () => {
    const state = startPageLoad(createPageLoadState(), 'about:blank', 1000)
    expect(pageNavigating(state)).toBe(false)
    expect(loadingBarVisualFor(state, 2000, false)).toBeNull()
    expect(loadingBarShownFor(state, 2000)).toBe(false)
  })
})
