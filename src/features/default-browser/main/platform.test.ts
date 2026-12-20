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
