import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import afterPack, { ELECTRON_FUSES, type AfterPackContext } from './after-pack.mjs'

function makeContext(electronPlatformName: string, appOutDir: string, provisioningProfile?: string): {
  context: AfterPackContext
  fuseCalls: Array<Record<string, unknown>>
} {
  const fuseCalls: Array<Record<string, unknown>> = []
  const context: AfterPackContext = {
    electronPlatformName,
    appOutDir,
    packager: {
      appInfo: { productFilename: 'Pola' },
      platformSpecificBuildOptions: provisioningProfile ? { provisioningProfile } : {},
      addElectronFuses: async (_ctx, fuses) => {
        fuseCalls.push(fuses)
      }
    }
  }
  return { context, fuseCalls }
}

describe('afterPack packaging hook', () => {
  it('keeps embedded ASAR integrity validation enabled', () => {
    expect(ELECTRON_FUSES).toMatchObject({ 4: true })
  })

  it('applies Electron fuses on macOS and removes a stale dev provisioning profile', async () => {
    const appOutDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-after-pack-'))
    try {
      const contents = path.join(appOutDir, 'Pola.app', 'Contents')
      fs.mkdirSync(contents, { recursive: true })
      const staleProfile = path.join(contents, 'embedded.provisionprofile')
      fs.writeFileSync(staleProfile, 'stale')
      const { context, fuseCalls } = makeContext('darwin', appOutDir)
      await afterPack(context, { env: {} })
      expect(fuseCalls).toEqual([ELECTRON_FUSES])
      expect(fs.existsSync(staleProfile)).toBe(false)
    } finally {
      fs.rmSync(appOutDir, { recursive: true, force: true })
    }
  })

  it('keeps a configured provisioning profile on macOS', async () => {
    const appOutDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-after-pack-'))
    try {
      const contents = path.join(appOutDir, 'Pola.app', 'Contents')
      fs.mkdirSync(contents, { recursive: true })
      const profile = path.join(contents, 'embedded.provisionprofile')
      fs.writeFileSync(profile, 'signed')
      const { context, fuseCalls } = makeContext('darwin', appOutDir, '/tmp/profile.provisionprofile')
      await afterPack(context, { env: {} })
      expect(fuseCalls).toEqual([ELECTRON_FUSES])
      expect(fs.existsSync(profile)).toBe(true)
    } finally {
      fs.rmSync(appOutDir, { recursive: true, force: true })
    }
  })

  it('applies fuses on Windows and Linux', async () => {
    const { context, fuseCalls } = makeContext('win32', '/tmp/pola-out')
    await afterPack(context, { env: {} })
    expect(fuseCalls).toEqual([ELECTRON_FUSES])

    const linux = makeContext('linux', '/tmp/pola-out')
    await afterPack(linux.context, { env: {} })
    expect(linux.fuseCalls).toEqual([ELECTRON_FUSES])
  })
})
