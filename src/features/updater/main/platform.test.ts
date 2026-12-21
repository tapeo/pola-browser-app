import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  app: {
    isInApplicationsFolder: vi.fn(() => true),
    quit: vi.fn()
  },
  autoUpdater: {
    on: vi.fn(),
    once: vi.fn(),
    removeListener: vi.fn(),
    setFeedURL: vi.fn(),
    checkForUpdates: vi.fn(),
    quitAndInstall: vi.fn()
  }
}))

import { DEFAULT_FEED_URL, DEFAULT_WINDOWS_FEED_URL, defaultFeedUrlFor } from '../shared/constants'
import { updaterDriverFor } from './platform'
import { createWin32UpdaterDriver } from './platform.win32'

describe('updaterDriverFor', () => {
  it('supports darwin and win32 and marks linux unsupported', () => {
    const darwin = updaterDriverFor('darwin')
    const win32 = updaterDriverFor('win32')
    const linux = updaterDriverFor('linux')

    expect(darwin.isSupported()).toBe(true)
    expect(darwin.stagingFileName('1.0.5', 'https://example.com/a.zip')).toBe('pola-1.0.5-arm64-mac.zip')

    expect(win32.isSupported()).toBe(true)
    expect(win32.isInApplicationsFolder()).toBe(true)
    expect(win32.stagingFileName('1.0.5', 'https://example.com/a.exe')).toBe('pola-1.0.5-win-setup.exe')

    expect(linux.isSupported()).toBe(false)
    expect(linux.isInApplicationsFolder()).toBe(false)
  })
})

describe('createWin32UpdaterDriver', () => {
  it('reports signed builds based on Authenticode verification of the running executable', async () => {
    const signed = createWin32UpdaterDriver({
      executablePath: () => 'C:\\Program Files\\Pola\\Pola.exe',
      verifyExecutable: async () => ({
        valid: true,
        status: 'Valid',
        thumbprint: 'AABBCC',
        subject: 'CN=Pola'
      })
    })
    await expect(signed.isSignedBuild()).resolves.toBe(true)

    const unsigned = createWin32UpdaterDriver({
      executablePath: () => 'C:\\Users\\me\\Pola.exe',
      verifyExecutable: async () => ({
        valid: false,
        status: 'NotSigned',
        thumbprint: null,
        subject: null
      })
    })
    await expect(unsigned.isSignedBuild()).resolves.toBe(false)
  })
})

describe('defaultFeedUrlFor', () => {
  it('returns the Windows feed URL on win32 and macOS URL otherwise', () => {
    expect(defaultFeedUrlFor('win32')).toBe(DEFAULT_WINDOWS_FEED_URL)
    expect(defaultFeedUrlFor('darwin')).toBe(DEFAULT_FEED_URL)
  })
})
