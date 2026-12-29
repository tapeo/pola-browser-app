import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { generateKeyPairSync } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { signManifest } from './release-publish.mjs'
import { derivePublicKey, openManifest } from './release-manifest.mjs'

function asset(name: string, digit: string): { name: string; sha256: string; size: number } {
  return { name, sha256: digit.repeat(64), size: 10 }
}

describe('release publish manifest', () => {
  let dir: string
  let previousKey: string | undefined

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-publish-'))
    previousKey = process.env.POLA_UPDATE_SIGNING_KEY
  })

  afterEach(() => {
    if (previousKey === undefined) {
      delete process.env.POLA_UPDATE_SIGNING_KEY
    } else {
      process.env.POLA_UPDATE_SIGNING_KEY = previousKey
    }
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('signs the manifest with the PEM text in POLA_UPDATE_SIGNING_KEY', () => {
    const { privateKey } = generateKeyPairSync('ed25519')
    const privatePem = privateKey.export({ format: 'pem', type: 'pkcs8' }).toString()
    process.env.POLA_UPDATE_SIGNING_KEY = privatePem
    const publicKey = derivePublicKey(privatePem)
    const manifest = signManifest({
      release: { version: '1.2.0', buildVersion: 1020, tag: 'v1.2.0' },
      notes: { items: ['First note'] },
      artifacts: {
        zip: asset('Pola-1.2.0-arm64-mac.zip', 'a'),
        dmg: asset('Pola-1.2.0-arm64.dmg', 'b'),
        windows: asset('Pola-1.2.0-x64-Setup.exe', 'c'),
        deb: asset('Pola-1.2.0-x64.deb', 'd'),
        rpm: asset('Pola-1.2.0-x64.rpm', 'e'),
        appImage: asset('Pola-x64.AppImage', 'f'),
        appImageZsync: asset('Pola-x64.AppImage.zsync', '1')
      },
      publicKey,
      outputDir: dir
    })
    expect(manifest.name).toBe('latest.json')
    expect(manifest.path).toBe(path.join(dir, 'latest.json'))
    const opened = openManifest(fs.readFileSync(manifest.path, 'utf8'), publicKey)
    expect(opened).toMatchObject({
      version: '1.2.0',
      buildVersion: 1020,
      notes: ['First note'],
      artifact: {
        url: 'https://github.com/tapeo/pola-browser-app/releases/download/v1.2.0/Pola-1.2.0-arm64-mac.zip',
        sha256: 'a'.repeat(64),
        size: 10
      }
    })
    expect(fs.existsSync(path.join(dir, 'Pola-1.2.0-manifest.json'))).toBe(false)
  })
})
