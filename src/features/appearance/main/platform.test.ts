import { describe, expect, it, vi } from 'vitest'
import { appearanceDriverFor } from './platform'
import { darwinAppearanceDriver } from './platform.darwin'
import {
  createWin32AppearanceDriver,
  normalizeWindowsAccentColor,
  win32AppearanceDriver,
  type Win32AppearanceDeps
} from './platform.win32'

describe('appearance platform drivers', () => {
  it('selects the right driver per platform', () => {
    expect(appearanceDriverFor('darwin')).toBe(darwinAppearanceDriver)
    expect(appearanceDriverFor('win32')).toBe(win32AppearanceDriver)
  })

  it('normalizes Windows RRGGBBAA accent colors', () => {
    expect(normalizeWindowsAccentColor('0078D7ff')).toBe('#0078d7')
    expect(normalizeWindowsAccentColor('#0078d780')).toBe('#0078d780')
    expect(normalizeWindowsAccentColor('0078d7')).toBe('#0078d7')
    expect(normalizeWindowsAccentColor('not-a-color')).toBeNull()
    expect(normalizeWindowsAccentColor(undefined)).toBeNull()
  })

  it('uses fallbacks in standard Windows mode without querying Win32 classic colors', () => {
    const getColor = vi.fn(() => '#ffffff')
    const deps: Win32AppearanceDeps = {
      shouldUseHighContrastColors: () => false,
      getColor,
      getAccentColor: () => '0078d7ff',
      on: vi.fn(),
      off: vi.fn()
    }
    const driver = createWin32AppearanceDriver(deps)
    expect(driver.systemColor('label', 'rgba(0, 0, 0, 0.85)')).toBe('rgba(0, 0, 0, 0.85)')
    expect(getColor).not.toHaveBeenCalled()
    expect(driver.accentColor()).toBe('#0078d7')
  })

  it('maps system colors when Windows high contrast mode is enabled', () => {
    const getColor = vi.fn((name: string) => (name === 'window-text' ? '#ffff00' : '#000000'))
    const deps: Win32AppearanceDeps = {
      shouldUseHighContrastColors: () => true,
      getColor,
      getAccentColor: () => 'ff00ff',
      on: vi.fn(),
      off: vi.fn()
    }
    const driver = createWin32AppearanceDriver(deps)
    expect(driver.systemColor('label', '#111111')).toBe('#ffff00')
    expect(driver.systemColor('window-background', '#eeeeee')).toBe('#000000')
    expect(driver.systemColor('separator', '#cccccc')).toBe('#cccccc')
  })

  it('subscribes and unsubscribes Windows accent and color events', () => {
    const on = vi.fn()
    const off = vi.fn()
    const deps: Win32AppearanceDeps = {
      shouldUseHighContrastColors: () => false,
      getColor: () => '',
      getAccentColor: () => '',
      on,
      off
    }
    const driver = createWin32AppearanceDriver(deps)
    const listener = vi.fn()
    const unsubscribe = driver.subscribeColorChanges(listener)
    expect(on).toHaveBeenCalledWith('accent-color-changed', listener)
    expect(on).toHaveBeenCalledWith('color-changed', listener)
    unsubscribe()
    expect(off).toHaveBeenCalledWith('accent-color-changed', listener)
    expect(off).toHaveBeenCalledWith('color-changed', listener)
  })
})
