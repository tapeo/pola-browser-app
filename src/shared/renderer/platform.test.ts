import { afterEach, describe, expect, it } from 'vitest'
import { applyPlatformAttribute, currentRendererPlatform } from './platform'

interface FakeRoot {
  dataset: Record<string, string>
}

describe('renderer platform', () => {
  const originalWindow = (globalThis as { window?: unknown }).window

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window
    } else {
      ;(globalThis as { window?: unknown }).window = originalWindow
    }
  })

  function setWindowPlatform(platform: string): void {
    ;(globalThis as { window?: unknown }).window = { pola: { platform } }
  }

  it('resolves the platform exposed by preload', () => {
    setWindowPlatform('win32')
    expect(currentRendererPlatform()).toBe('win32')
  })

  it('sets the platform attribute on the root element', () => {
    setWindowPlatform('darwin')
    const root: FakeRoot = { dataset: {} }
    const platform = applyPlatformAttribute(root as unknown as HTMLElement)
    expect(platform).toBe('darwin')
    expect(root.dataset.platform).toBe('darwin')
  })
})
