import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  app: {
    isInApplicationsFolder: vi.fn(() => true),
    setAsDefaultProtocolClient: vi.fn(() => true)
  },
  shell: {
    openExternal: vi.fn(async () => undefined)
  }
}))

import { defaultBrowserDriverFor } from './platform'
import { LINUX_DESKTOP_FILE } from './desktop-entry.linux'
import { createLinuxDefaultBrowserDriver, desktopFileFromXdgOutput, type LinuxDefaultBrowserDeps } from './platform.linux'
import {
  WINDOWS_DEFAULT_APPS_APP_URL,
  WINDOWS_DEFAULT_APPS_FALLBACK_URL,
  createWin32DefaultBrowserDriver
} from './platform.win32'

describe('defaultBrowserDriverFor', () => {
  it('returns distinct drivers for darwin, win32 and linux', () => {
    const darwin = defaultBrowserDriverFor('darwin')
    const win32 = defaultBrowserDriverFor('win32')
    const linux = defaultBrowserDriverFor('linux')
    expect(darwin).not.toBe(win32)
    expect(win32).not.toBe(linux)
    expect(win32.isInApplicationsFolder()).toBe(true)
    expect(linux.isInApplicationsFolder()).toBe(true)
  })
})

describe('createLinuxDefaultBrowserDriver', () => {
  interface TestDeps extends LinuxDefaultBrowserDeps {
    calls: string[][]
  }

  function makeDeps(): TestDeps {
    const calls: string[][] = []
    return {
      calls,
      run: async (command: string, args: string[]) => {
        calls.push([command, ...args])
        if (command === 'xdg-settings' && args[0] === 'get') {
          return { ok: true, stdout: `${LINUX_DESKTOP_FILE}\n` }
        }
        return { ok: true, stdout: '' }
      },
      setProtocolClient: () => true,
      isDefaultProtocolClient: () => false,
      installDesktopEntry: async () => {
        calls.push(['install-desktop-entry'])
      },
      refreshDesktopEntry: () => undefined
    }
  }

  it('reads the default browser desktop file from xdg-settings output', () => {
    expect(desktopFileFromXdgOutput('google-chrome.desktop\n')).toBe('google-chrome.desktop')
    expect(desktopFileFromXdgOutput('/usr/share/applications/pola.desktop\n')).toBe('pola.desktop')
    expect(desktopFileFromXdgOutput('')).toBeNull()
  })

  it('detects Pola as default from xdg-settings or protocol handlers', async () => {
    const deps = makeDeps()
    const driver = createLinuxDefaultBrowserDriver(deps)
    await expect(driver.isDefaultBrowser()).resolves.toBe(true)
    expect(deps.calls).toEqual([['xdg-settings', 'get', 'default-web-browser']])

    const chromeDeps = makeDeps()
    chromeDeps.run = async () => ({ ok: true, stdout: 'google-chrome.desktop\n' })
    const chromeDriver = createLinuxDefaultBrowserDriver(chromeDeps)
    await expect(chromeDriver.isDefaultBrowser()).resolves.toBe(false)
    chromeDeps.isDefaultProtocolClient = () => true
    await expect(chromeDriver.isDefaultBrowser()).resolves.toBe(true)
  })

  it('sets xdg-settings and the http, https and text/html MIME defaults', async () => {
    const deps = makeDeps()
    const driver = createLinuxDefaultBrowserDriver(deps)
    const protocols: string[] = []
    deps.setProtocolClient = (scheme: 'http' | 'https') => {
      protocols.push(scheme)
      return true
    }
    await expect(driver.setAsDefaultProtocols()).resolves.toBe(true)
    expect(protocols).toEqual(['http', 'https'])
    expect(deps.calls).toEqual([
      ['install-desktop-entry'],
      ['xdg-settings', 'set', 'default-web-browser', LINUX_DESKTOP_FILE],
      ['xdg-mime', 'default', LINUX_DESKTOP_FILE, 'text/html'],
      ['xdg-mime', 'default', LINUX_DESKTOP_FILE, 'x-scheme-handler/http'],
      ['xdg-mime', 'default', LINUX_DESKTOP_FILE, 'x-scheme-handler/https']
    ])
  })

  it('returns false when every xdg command and protocol registration fails', async () => {
    const driver = createLinuxDefaultBrowserDriver({
      run: async () => ({ ok: false, stdout: '' }),
      setProtocolClient: () => false,
      isDefaultProtocolClient: () => false,
      installDesktopEntry: async () => undefined,
      refreshDesktopEntry: () => undefined
    })
    await expect(driver.setAsDefaultProtocols()).resolves.toBe(false)
  })

  it('changes no system setting when the AppImage desktop entry cannot be added', async () => {
    const deps = makeDeps()
    deps.installDesktopEntry = async () => {
      throw new Error('read-only home')
    }
    await expect(createLinuxDefaultBrowserDriver(deps).setAsDefaultProtocols()).resolves.toBe(false)
    expect(deps.calls).toEqual([])
  })
})

describe('createWin32DefaultBrowserDriver', () => {
  it('registers http/https best-effort and opens Pola in Windows Default Apps', async () => {
    const protocols: string[] = []
    const opened: string[] = []
    const driver = createWin32DefaultBrowserDriver({
      setProtocolClient: (scheme) => {
        protocols.push(scheme)
        return true
      },
      openExternal: async (url) => {
        opened.push(url)
      }
    })
    await expect(driver.setAsDefaultProtocols()).resolves.toBe(true)
    expect(protocols).toEqual(['http', 'https'])
    expect(opened).toEqual([WINDOWS_DEFAULT_APPS_APP_URL])
  })

  it('falls back to generic Default Apps settings when the app deep link fails', async () => {
    const opened: string[] = []
    const driver = createWin32DefaultBrowserDriver({
      setProtocolClient: () => {
        throw new Error('blocked')
      },
      openExternal: async (url) => {
        opened.push(url)
        if (url === WINDOWS_DEFAULT_APPS_APP_URL) {
          throw new Error('unsupported')
        }
      }
    })
    await expect(driver.setAsDefaultProtocols()).resolves.toBe(true)
    expect(opened).toEqual([WINDOWS_DEFAULT_APPS_APP_URL, WINDOWS_DEFAULT_APPS_FALLBACK_URL])
  })

  it('returns false when both Windows settings URLs fail to open', async () => {
    const driver = createWin32DefaultBrowserDriver({
      setProtocolClient: () => false,
      openExternal: async () => {
        throw new Error('unavailable')
      }
    })
    await expect(driver.setAsDefaultProtocols()).resolves.toBe(false)
  })
})
