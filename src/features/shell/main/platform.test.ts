import type { BrowserWindow } from 'electron'
import { describe, expect, it, vi } from 'vitest'
import { WINDOWS_TITLEBAR_HEIGHT } from '@/shared/common/constants'
import { shellWindowDriverFor } from './platform'
import { darwinShellWindowDriver } from './platform.darwin'
import {
  buildTitleBarOverlay,
  createWin32ShellWindowDriver,
  parseWindowsBuild,
  resolveOpaqueWindowBackground,
  resolveOverlaySymbolColor,
  resolveWindowsMaterial,
  win32ShellWindowDriver
} from './platform.win32'

describe('shell window drivers', () => {
  it('returns macOS chrome options without top chrome inset', () => {
    const driver = shellWindowDriverFor('darwin')
    expect(driver).toBe(darwinShellWindowDriver)
    expect(driver.topChromeHeight()).toBe(0)
    expect(driver.supportsNativeBackdrop()).toBe(true)
    expect(driver.mainWindowChromeOptions().titleBarStyle).toBe('hiddenInset')
    expect(driver.mainWindowChromeOptions().trafficLightPosition).toEqual({ x: 16, y: 15 })
    expect(driver.auxiliaryWindowChromeOptions()).toEqual(driver.mainWindowChromeOptions())
  })

  it('moves the macOS traffic lights to the side of the sidebar', () => {
    const setWindowButtonPosition = vi.fn()
    const fakeWindow = {
      isDestroyed: () => false,
      isFullScreen: () => false,
      setWindowButtonVisibility: vi.fn(),
      setWindowButtonPosition
    } as unknown as BrowserWindow
    const apply = (side: 'left' | 'right'): void => {
      darwinShellWindowDriver.applySidebarTrafficLights(fakeWindow, { shown: true, side, windowWidth: 1000 })
    }
    apply('left')
    apply('right')
    apply('right')
    apply('left')
    expect(setWindowButtonPosition.mock.calls).toEqual([[{ x: 16, y: 15 }], [{ x: 924, y: 15 }], [{ x: 16, y: 15 }]])
  })

  it('selects the linux driver with an opaque hidden title bar', () => {
    const driver = shellWindowDriverFor('linux')
    expect(driver.topChromeHeight()).toBe(WINDOWS_TITLEBAR_HEIGHT)
    expect(driver.supportsNativeBackdrop()).toBe(false)
    expect(driver.mainWindowChromeOptions({ dark: true, backgroundColor: '#181614' })).toEqual({
      titleBarStyle: 'hidden',
      titleBarOverlay: { color: '#00000000', height: WINDOWS_TITLEBAR_HEIGHT },
      autoHideMenuBar: true,
      backgroundColor: '#181614'
    })
    expect(driver.auxiliaryWindowChromeOptions(undefined, { dark: false })).toEqual({
      titleBarStyle: 'hidden',
      titleBarOverlay: { color: '#00000000', height: WINDOWS_TITLEBAR_HEIGHT },
      autoHideMenuBar: true,
      backgroundColor: '#ececec'
    })
  })

  it('selects the win32 driver for Windows', () => {
    expect(shellWindowDriverFor('win32')).toBe(win32ShellWindowDriver)
  })
})

describe('win32 shell window driver', () => {
  it('parses Windows build numbers and picks native backdrop material', () => {
    expect(parseWindowsBuild('10.0.22631')).toBe(22631)
    expect(parseWindowsBuild('10.0.19045')).toBe(19045)
    expect(parseWindowsBuild('6.8.0-generic')).toBeNull()
    expect(resolveWindowsMaterial('10.0.22631')).toBe('tabbed')
    expect(resolveWindowsMaterial('10.0.22000')).toBe('mica')
    expect(resolveWindowsMaterial('10.0.19045')).toBeNull()
    expect(resolveWindowsMaterial('6.8.0')).toBeNull()
  })

  it('normalizes overlay symbol and opaque background colors', () => {
    expect(resolveOverlaySymbolColor(false, '#abc')).toBe('#aabbcc')
    expect(resolveOverlaySymbolColor(true, '#112233cc')).toBe('#112233')
    expect(resolveOverlaySymbolColor(false, 'rgba(0, 0, 0, 0.85)')).toBe('#1f1f1f')
    expect(resolveOverlaySymbolColor(true)).toBe('#e5e5e5')
    expect(resolveOpaqueWindowBackground(false, '#fafafa')).toBe('#fafafa')
    expect(resolveOpaqueWindowBackground(true)).toBe('#323232')
  })

  it('uses hidden titleBarOverlay and tabbed Mica on Windows 11 22H2+', () => {
    const driver = createWin32ShellWindowDriver('10.0.22631')
    expect(driver.topChromeHeight()).toBe(WINDOWS_TITLEBAR_HEIGHT)
    expect(driver.supportsNativeBackdrop()).toBe(true)
    const options = driver.mainWindowChromeOptions({ dark: true, symbolColor: '#f0f0f0' })
    expect(options).toEqual({
      titleBarStyle: 'hidden',
      titleBarOverlay: buildTitleBarOverlay({ dark: true, symbolColor: '#f0f0f0' }),
      autoHideMenuBar: true,
      backgroundMaterial: 'tabbed',
      backgroundColor: '#00000000'
    })
    expect(driver.auxiliaryWindowChromeOptions(undefined, { dark: false })).toEqual({
      titleBarStyle: 'hidden',
      titleBarOverlay: buildTitleBarOverlay({ dark: false }),
      autoHideMenuBar: true,
      backgroundMaterial: 'tabbed',
      backgroundColor: '#00000000'
    })
  })

  it('falls back to opaque background without backgroundMaterial on Windows 10', () => {
    const driver = createWin32ShellWindowDriver('10.0.19045')
    expect(driver.topChromeHeight()).toBe(WINDOWS_TITLEBAR_HEIGHT)
    expect(driver.supportsNativeBackdrop()).toBe(false)
    const options = driver.mainWindowChromeOptions({ dark: true, backgroundColor: '#181614' })
    expect(options.backgroundMaterial).toBeUndefined()
    expect(options.backgroundColor).toBe('#181614')
    expect(options.titleBarStyle).toBe('hidden')
    expect(options.autoHideMenuBar).toBe(true)
  })

  it('hides menu bar and syncs titleBarOverlay and opaque fallback at runtime', () => {
    const setMenuBarVisibility = vi.fn()
    const setTitleBarOverlay = vi.fn()
    const setBackgroundColor = vi.fn()
    const fakeWindow = {
      isDestroyed: () => false,
      setMenuBarVisibility,
      setTitleBarOverlay,
      setBackgroundColor
    } as unknown as BrowserWindow

    const win11 = createWin32ShellWindowDriver('10.0.22631')
    win11.configureWindow(fakeWindow)
    expect(setMenuBarVisibility).toHaveBeenCalledWith(false)
    win11.applyWindowTheme(fakeWindow, { dark: true, symbolColor: '#ededed', backgroundColor: '#121212' })
    expect(setTitleBarOverlay).toHaveBeenCalledWith({
      color: '#00000000',
      symbolColor: '#ededed',
      height: WINDOWS_TITLEBAR_HEIGHT
    })
    expect(setBackgroundColor).not.toHaveBeenCalled()

    const win10 = createWin32ShellWindowDriver('10.0.19045')
    win10.applyWindowTheme(fakeWindow, { dark: false, backgroundColor: '#f5f5f5' })
    expect(setBackgroundColor).toHaveBeenCalledWith('#f5f5f5')
  })
})
