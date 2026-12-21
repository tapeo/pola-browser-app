import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  app: {
    getPath: vi.fn((name: string) => {
      if (name === 'home') {
        return '/mock/home'
      }
      return '/mock/AppData/Roaming'
    })
  }
}))

import { resolveLinuxZenDataDir } from './platform.linux'
import { zenImportDriverFor } from './platform'

describe('zenImportDriverFor', () => {
  it('supports darwin, win32 and linux', () => {
    expect(zenImportDriverFor('darwin').isSupported()).toBe(true)
    expect(zenImportDriverFor('win32').isSupported()).toBe(true)
    expect(zenImportDriverFor('linux').isSupported()).toBe(true)
  })

  it('opens Files & Folders settings on macOS only', () => {
    expect(zenImportDriverFor('darwin').accessSettingsUrl()).toBe(
      'x-apple.systempreferences:com.apple.preference.security?Privacy_FilesAndFolders'
    )
    expect(zenImportDriverFor('win32').accessSettingsUrl()).toBe('')
    expect(zenImportDriverFor('linux').accessSettingsUrl()).toBe('')
  })

  it('reads the Zen data folder under appData', () => {
    expect(zenImportDriverFor('darwin').dataDir()).toBe(path.join('/mock/AppData/Roaming', 'zen'))
  })

  it('finds the native and Flatpak Zen data folders on Linux', () => {
    expect(resolveLinuxZenDataDir('/home/me', (dir) => dir === path.join('/home/me', '.zen'))).toBe(
      path.join('/home/me', '.zen')
    )
    const flatpak = path.join('/home/me', '.var', 'app', 'app.zen_browser.zen', 'zen')
    expect(resolveLinuxZenDataDir('/home/me', (dir) => dir === flatpak)).toBe(flatpak)
    expect(resolveLinuxZenDataDir('/home/me', () => false)).toBe(path.join('/home/me', '.zen'))
    expect(zenImportDriverFor('linux').dataDir()).toBe(path.join('/mock/home', '.zen'))
  })
})
