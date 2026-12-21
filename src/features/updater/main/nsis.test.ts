import { describe, expect, it, vi } from 'vitest'

vi.mock('electron', () => ({
  app: {
    quit: vi.fn()
  }
}))

import type { UpdaterReleaseView } from '@/shared/common/types'
import {
  NSIS_SILENT_UPDATE_ARGS,
  createNsisInstaller,
  parseAuthenticodeOutput,
  verifyAuthenticodeSignature
} from './nsis'

const release: UpdaterReleaseView = {
  version: '1.0.5',
  releasedAt: '2026-12-28T10:00:00Z',
  minMacOS: '',
  minWindows: '10.0.19041',
  notes: ['Windows support'],
  notesUrl: null,
  downloadPageUrl: null
}

describe('parseAuthenticodeOutput', () => {
  it('accepts a Valid Authenticode signature with a thumbprint', () => {
    const parsed = parseAuthenticodeOutput(
      JSON.stringify({ status: 'Valid', thumbprint: 'aabbcc1122', subject: 'CN=Pola Browser' })
    )
    expect(parsed).toEqual({
      valid: true,
      status: 'Valid',
      thumbprint: 'AABBCC1122',
      subject: 'CN=Pola Browser'
    })
  })

  it('rejects unsigned, invalid or malformed output', () => {
    expect(parseAuthenticodeOutput(JSON.stringify({ status: 'NotSigned', thumbprint: null })).valid).toBe(false)
    expect(parseAuthenticodeOutput(JSON.stringify({ status: 'HashMismatch', thumbprint: 'AA' })).valid).toBe(false)
    expect(parseAuthenticodeOutput('').valid).toBe(false)
    expect(parseAuthenticodeOutput('not-json').valid).toBe(false)
  })
})

describe('verifyAuthenticodeSignature', () => {
  it('returns unavailable when PowerShell fails', async () => {
    const res = await verifyAuthenticodeSignature('C:\\Pola.exe', async () => ({ ok: false, stdout: '' }))
    expect(res.valid).toBe(false)
    expect(res.status).toBe('Unavailable')
  })

  it('parses valid PowerShell JSON output', async () => {
    const res = await verifyAuthenticodeSignature('C:\\Pola.exe', async () => ({
      ok: true,
      stdout: '{"status":"Valid","thumbprint":"deadbeef","subject":"CN=Pola"}'
    }))
    expect(res.valid).toBe(true)
    expect(res.thumbprint).toBe('DEADBEEF')
  })
})

describe('createNsisInstaller', () => {
  it('verifies Authenticode signature and spawns the staged NSIS installer silently on quitAndInstall', async () => {
    const spawned: Array<{ filePath: string; args: string[] }> = []
    let quitCalls = 0
    const installer = createNsisInstaller({
      verifySignature: async () => ({
        valid: true,
        status: 'Valid',
        thumbprint: 'ABCD1234',
        subject: 'CN=Pola'
      }),
      currentExecutablePath: () => 'C:\\Users\\me\\AppData\\Local\\Programs\\Pola\\Pola.exe',
      fileExistsAndNonEmpty: () => true,
      spawnInstaller: (filePath, args) => spawned.push({ filePath, args }),
      quitApp: () => {
        quitCalls += 1
      }
    })

    await installer.install('C:\\Users\\me\\AppData\\Roaming\\Pola\\updates-staging\\pola-1.0.5-win-setup.exe', release)
    installer.quitAndInstall()

    expect(spawned).toEqual([
      {
        filePath: 'C:\\Users\\me\\AppData\\Roaming\\Pola\\updates-staging\\pola-1.0.5-win-setup.exe',
        args: [...NSIS_SILENT_UPDATE_ARGS]
      }
    ])
    expect(quitCalls).toBe(1)
  })

  it('rejects missing, unsigned, or mismatched-publisher installers', async () => {
    const missingInstaller = createNsisInstaller({
      verifySignature: async () => ({ valid: true, status: 'Valid', thumbprint: 'AA', subject: null }),
      currentExecutablePath: () => 'C:\\Pola.exe',
      fileExistsAndNonEmpty: () => false,
      spawnInstaller: () => undefined,
      quitApp: () => undefined
    })
    await expect(missingInstaller.install('C:\\missing.exe', release)).rejects.toMatchObject({ code: 'install_failed' })

    const unsignedInstaller = createNsisInstaller({
      verifySignature: async () => ({ valid: false, status: 'NotSigned', thumbprint: null, subject: null }),
      currentExecutablePath: () => 'C:\\Pola.exe',
      fileExistsAndNonEmpty: () => true,
      spawnInstaller: () => undefined,
      quitApp: () => undefined
    })
    await expect(unsignedInstaller.install('C:\\setup.exe', release)).rejects.toMatchObject({ code: 'invalid_signature' })

    const mismatchedInstaller = createNsisInstaller({
      verifySignature: async (filePath) => ({
        valid: true,
        status: 'Valid',
        thumbprint: filePath.includes('setup') ? 'OTHER999' : 'POLA111',
        subject: null
      }),
      currentExecutablePath: () => 'C:\\Pola.exe',
      fileExistsAndNonEmpty: () => true,
      spawnInstaller: () => undefined,
      quitApp: () => undefined
    })
    await expect(mismatchedInstaller.install('C:\\setup.exe', release)).rejects.toMatchObject({ code: 'invalid_signature' })
    expect(() => mismatchedInstaller.quitAndInstall()).toThrowError()
  })
})
