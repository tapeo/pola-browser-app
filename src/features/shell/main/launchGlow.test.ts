import { describe, expect, it, vi } from 'vitest'
import { launchGlowColor } from './launchGlow'

vi.mock('electron', () => ({ systemPreferences: {}, WebContentsView: class {} }))

describe('launchGlowColor', () => {
  it('is white on dark themes and tinted with the accent on light ones', () => {
    expect(launchGlowColor({ dark: true, accent: '#2b63d8' })).toBe('white')
    expect(launchGlowColor({ dark: false, accent: '#2b63d8' })).toBe('color-mix(in srgb, #2b63d8 55%, white)')
  })

  it('falls back to white without a usable accent', () => {
    expect(launchGlowColor({ dark: false })).toBe('white')
    expect(launchGlowColor({ dark: false, accent: 'red</style><script>' })).toBe('white')
  })
})
