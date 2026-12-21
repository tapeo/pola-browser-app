import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  app: {
    getPath: vi.fn(() => '/mock/AppData/Roaming')
  }
}))

import { chromeNotFoundMessage } from '../shared/messages'
import { chromeImportDriverFor } from './platform'
import { resolveLinuxChromeDataDir } from './platform.linux'
import { resolveWin32ChromeDataDir } from './platform.win32'

describe('chromeImportDriverFor', () => {
  it('supports darwin, win32 and linux', () => {
    expect(chromeImportDriverFor('darwin').isSupported()).toBe(true)
    expect(chromeImportDriverFor('win32').isSupported()).toBe(true)
    expect(chromeImportDriverFor('linux').isSupported()).toBe(true)
  })

  it('opens Files & Folders settings on macOS only', () => {
    expect(chromeImportDriverFor('darwin').accessSettingsUrl()).toBe(
      'x-apple.systempreferences:com.apple.preference.security?Privacy_FilesAndFolders'
    )
    expect(chromeImportDriverFor('win32').accessSettingsUrl()).toBe('')
    expect(chromeImportDriverFor('linux').accessSettingsUrl()).toBe('')
  })
})

describe('resolveWin32ChromeDataDir', () => {
  it('uses LOCALAPPDATA when set', () => {
    const dir = resolveWin32ChromeDataDir({ LOCALAPPDATA: '/users/me/AppData/Local' })
    expect(dir).toBe(path.join('/users/me/AppData/Local', 'Google', 'Chrome', 'User Data'))
  })

  it('derives Local from appDataDir when LOCALAPPDATA is missing', () => {
    const dir = resolveWin32ChromeDataDir({}, '/users/me/AppData/Roaming')
    expect(dir).toBe(path.resolve('/users/me/AppData/Roaming', '..', 'Local', 'Google', 'Chrome', 'User Data'))
  })
})

describe('resolveLinuxChromeDataDir', () => {
  it('uses the XDG config directory google-chrome folder', () => {
    expect(resolveLinuxChromeDataDir('/home/me/.config')).toBe(path.join('/home/me/.config', 'google-chrome'))
  })
})

describe('chromeNotFoundMessage', () => {
  it('adapts the device noun by platform', () => {
    expect(chromeNotFoundMessage('darwin')).toBe('Google Chrome bookmarks were not found on this Mac.')
    expect(chromeNotFoundMessage('win32')).toBe('Google Chrome bookmarks were not found on this PC.')
    expect(chromeNotFoundMessage('linux')).toBe('Google Chrome bookmarks were not found on this computer.')
  })
})
