import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createWidevine, vmpSignaturePath, type WidevineComponents, type WidevineOptions } from './widevine'

function components(whenReady: () => Promise<unknown>): WidevineComponents {
  return { WIDEVINE_CDM_ID: 'widevine', whenReady: vi.fn(whenReady) }
}

describe('Widevine state', () => {
  let dir = ''

  function options(platform: NodeJS.Platform, available: WidevineComponents | null): WidevineOptions {
    return {
      components: available,
      platform,
      execPath: path.join(dir, 'MacOS', 'Pola'),
      userDataDir: path.join(dir, 'profile'),
      log: () => {}
    }
  }

  function write(file: string): void {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, 'signature')
  }

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-widevine-'))
  })

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('looks for the VMP signature beside the signed binary', () => {
    expect(vmpSignaturePath('darwin', '/Applications/Pola.app/Contents/MacOS/Pola')).toBe(
      // Joined by the host, so the separators match when the tests run on Windows.
      path.join('/Applications/Pola.app/Contents/Frameworks/Electron Framework.framework/Versions/A/Resources/Electron Framework.sig')
    )
    expect(vmpSignaturePath('win32', 'C:\\Pola\\Pola.exe')).toBe('C:\\Pola\\Pola.exe.sig')
    expect(vmpSignaturePath('linux', '/opt/Pola/pola')).toBeNull()
  })

  it('is installing, then ready in a signed build', async () => {
    for (const platform of ['darwin', 'win32'] as const) {
      const config = options(platform, components(async () => []))
      write(vmpSignaturePath(platform, config.execPath) as string)
      const widevine = createWidevine(config)
      expect(widevine.state()).toBe('installing')
      await widevine.whenSettled()
      expect(widevine.state()).toBe('ready')
    }
  })

  it('is unavailable without a signature and never downloads Widevine', async () => {
    const available = components(async () => [])
    const widevine = createWidevine(options('darwin', available))
    await widevine.whenSettled()
    expect(widevine.state()).toBe('unavailable')
    expect(available.whenReady).not.toHaveBeenCalled()
  })

  it('is unavailable without the component updater', () => {
    expect(createWidevine(options('linux', null)).state()).toBe('unavailable')
  })

  it('is unavailable when the download fails', async () => {
    const failing = components(async () => {
      throw new Error('offline')
    })
    const widevine = createWidevine(options('linux', failing))
    await widevine.whenSettled()
    expect(widevine.state()).toBe('unavailable')
  })

  it('asks Linux for a restart after the first download only', async () => {
    const first = createWidevine(options('linux', components(async () => [])))
    await first.whenSettled()
    expect(first.state()).toBe('restart')

    write(path.join(dir, 'profile', 'WidevineCdm', '4.10.1.0', 'manifest.json'))
    const next = createWidevine(options('linux', components(async () => [])))
    await next.whenSettled()
    expect(next.state()).toBe('ready')
  })
})
