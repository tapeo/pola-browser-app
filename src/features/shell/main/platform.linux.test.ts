import type { BrowserWindow } from 'electron'
import { describe, expect, it, vi } from 'vitest'
import { WINDOWS_TITLEBAR_HEIGHT } from '@/shared/common/constants'
import { createLinuxShellWindowDriver, isWaylandSession, linuxShellWindowDriver } from './platform.linux'

describe('linux shell window driver', () => {
  it('detects Wayland sessions from the environment', () => {
    expect(isWaylandSession({ XDG_SESSION_TYPE: 'wayland' })).toBe(true)
    expect(isWaylandSession({ WAYLAND_DISPLAY: 'wayland-0' })).toBe(true)
    expect(isWaylandSession({ XDG_SESSION_TYPE: 'x11' })).toBe(false)
    expect(isWaylandSession({})).toBe(false)
  })

  it('restores position and tracks the global cursor outside Wayland', () => {
    const driver = createLinuxShellWindowDriver({ XDG_SESSION_TYPE: 'x11' })
    expect(driver.supportsWindowPosition()).toBe(true)
    expect(driver.supportsGlobalCursor()).toBe(true)
  })

  it('skips window position and global cursor tracking on Wayland', () => {
    const driver = createLinuxShellWindowDriver({ XDG_SESSION_TYPE: 'wayland' })
    expect(driver.supportsWindowPosition()).toBe(false)
    expect(driver.supportsGlobalCursor()).toBe(false)
  })

  it('hides the menu bar and syncs the overlay and opaque background at runtime', () => {
    const setMenuBarVisibility = vi.fn()
    const setTitleBarOverlay = vi.fn()
    const setBackgroundColor = vi.fn()
    const fakeWindow = {
      isDestroyed: () => false,
      setMenuBarVisibility,
      setTitleBarOverlay,
      setBackgroundColor
    } as unknown as BrowserWindow
    linuxShellWindowDriver.configureWindow(fakeWindow)
    expect(setMenuBarVisibility).toHaveBeenCalledWith(false)
    linuxShellWindowDriver.applyWindowTheme(fakeWindow, {
      dark: true,
      symbolColor: '#ededed',
      backgroundColor: '#121212'
    })
    expect(setTitleBarOverlay).toHaveBeenCalledWith({
      color: '#00000000',
      height: WINDOWS_TITLEBAR_HEIGHT
    })
    expect(setBackgroundColor).toHaveBeenCalledWith('#121212')
  })
})
