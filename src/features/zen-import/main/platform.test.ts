import path from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  app: {
    getPath: vi.fn(() => '/mock/AppData/Roaming')
  }
}))

import { zenImportDriverFor } from './platform'

describe('zenImportDriverFor', () => {
  it('supports darwin and win32', () => {
    expect(zenImportDriverFor('darwin').isSupported()).toBe(true)
    expect(zenImportDriverFor('win32').isSupported()).toBe(true)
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
})
