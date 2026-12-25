import { beforeEach, describe, expect, it, vi } from 'vitest'

async function load() {
  return import('./launchGlow')
}

describe('launch glow claim', () => {
  beforeEach(() => vi.resetModules())

  it('is granted once per launch', async () => {
    const { claimLaunchGlow, launchGlowPhase } = await load()
    expect(claimLaunchGlow(true)).toBe(true)
    expect(claimLaunchGlow(true)).toBe(false)
    expect(launchGlowPhase()).toBe('played')
  })

  it('is used up by a launch that is not eligible', async () => {
    const { claimLaunchGlow, launchGlowPhase } = await load()
    expect(claimLaunchGlow(false)).toBe(false)
    expect(claimLaunchGlow(true)).toBe(false)
    expect(launchGlowPhase()).toBe('skipped')
  })

  it('is not granted after being cancelled', async () => {
    const { cancelLaunchGlow, claimLaunchGlow } = await load()
    cancelLaunchGlow()
    expect(claimLaunchGlow(true)).toBe(false)
  })
})
