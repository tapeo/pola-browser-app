import { describe, expect, it } from 'vitest'

import { faviconTarget } from './favicon-policy'

describe('faviconTarget', () => {
  it('skips an icon equal to the one on screen', () => {
    expect(faviconTarget({ favicon: 'a', displayed: 'a', withinBaseWindow: true })).toBe('skip')
    expect(faviconTarget({ favicon: 'a', displayed: 'a', withinBaseWindow: false })).toBe('skip')
  })

  it('saves the base icon within the load window', () => {
    expect(faviconTarget({ favicon: 'b', displayed: 'a', withinBaseWindow: true })).toBe('base')
  })

  it('shows a live icon after the load window', () => {
    expect(faviconTarget({ favicon: 'b', displayed: 'a', withinBaseWindow: false })).toBe('live')
  })
})
