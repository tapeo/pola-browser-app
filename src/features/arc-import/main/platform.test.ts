import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  app: {
    getPath: vi.fn(() => '/mock/AppData/Roaming')
  }
}))

import { arcNotFoundMessage } from '../shared/messages'
import { arcImportDriverFor } from './platform'
import { resolveWin32ArcDataDir } from './platform.win32'

const tempDirs: string[] = []

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-arc-win32-'))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('arcImportDriverFor', () => {
  it('supports darwin and win32, and marks linux unsupported', () => {
    expect(arcImportDriverFor('darwin').isSupported()).toBe(true)
    expect(arcImportDriverFor('win32').isSupported()).toBe(true)
    expect(arcImportDriverFor('linux').isSupported()).toBe(false)
  })

  it('opens Files & Folders settings on macOS only', () => {
    expect(arcImportDriverFor('darwin').accessSettingsUrl()).toBe(
      'x-apple.systempreferences:com.apple.preference.security?Privacy_FilesAndFolders'
    )
    expect(arcImportDriverFor('win32').accessSettingsUrl()).toBe('')
    expect(arcImportDriverFor('linux').accessSettingsUrl()).toBe('')
  })
})

describe('resolveWin32ArcDataDir', () => {
  it('prefers the MSIX package directory containing StorableSidebar.json', () => {
    const localAppData = makeTempDir()
    const emptyPkg = path.join(localAppData, 'Packages', 'TheBrowserCompany.Arc_111', 'LocalCache', 'Local', 'Arc')
    const activePkg = path.join(localAppData, 'Packages', 'TheBrowserCompany.Arc_222', 'LocalCache', 'Local', 'Arc')
    fs.mkdirSync(emptyPkg, { recursive: true })
    fs.mkdirSync(activePkg, { recursive: true })
    fs.writeFileSync(path.join(activePkg, 'StorableSidebar.json'), '{}', 'utf8')

    expect(resolveWin32ArcDataDir({ LOCALAPPDATA: localAppData })).toBe(activePkg)
  })

  it('falls back to the first existing MSIX Arc directory when no sidebar file exists yet', () => {
    const localAppData = makeTempDir()
    const pkgDir = path.join(localAppData, 'Packages', 'TheBrowserCompany.Arc_abc', 'LocalCache', 'Local', 'Arc')
    fs.mkdirSync(pkgDir, { recursive: true })

    expect(resolveWin32ArcDataDir({ LOCALAPPDATA: localAppData })).toBe(pkgDir)
  })

  it('falls back to LOCALAPPDATA/Arc when no MSIX package directory is present', () => {
    const localAppData = makeTempDir()
    expect(resolveWin32ArcDataDir({ LOCALAPPDATA: localAppData })).toBe(path.join(localAppData, 'Arc'))
  })

  it('derives Local from appDataDir when LOCALAPPDATA is unset', () => {
    const root = makeTempDir()
    const roaming = path.join(root, 'Roaming')
    fs.mkdirSync(roaming, { recursive: true })
    expect(resolveWin32ArcDataDir({}, roaming)).toBe(path.join(root, 'Local', 'Arc'))
  })
})

describe('arcNotFoundMessage', () => {
  it('adapts the device noun by platform', () => {
    expect(arcNotFoundMessage('darwin')).toBe('Arc data was not found on this Mac.')
    expect(arcNotFoundMessage('win32')).toBe('Arc data was not found on this PC.')
    expect(arcNotFoundMessage('linux')).toBe('Arc data was not found on this computer.')
  })
})
