import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { assertReleaseBundle, platformArtifactNames, SYNC_AUTH_URL } from './release-build.mjs'

const FEED = 'https://polabrowser.com/updates/v1/mac-arm64/latest.json'
const SETTINGS = `${FEED} public-key ${SYNC_AUTH_URL}`

describe('release artifact names', () => {
  it('names the AppImage zsync file beside the AppImage', () => {
    expect(platformArtifactNames('1.2.0').linux).toEqual({
      deb: 'Pola-1.2.0-x64.deb',
      rpm: 'Pola-1.2.0-x64.rpm',
      appImage: 'Pola-1.2.0-x64.AppImage',
      appImageZsync: 'Pola-1.2.0-x64.AppImage.zsync'
    })
  })
})

describe('release bundle check', () => {
  let dir: string
  let asar: string

  const check = (contents: string): void => {
    fs.writeFileSync(asar, contents)
    assertReleaseBundle(asar, 'mac-arm64', 'public-key')
  }

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-bundle-'))
    asar = path.join(dir, 'app.asar')
  })

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('accepts a bundle with the update and sign-in settings', () => {
    expect(() => check(SETTINGS)).not.toThrow()
  })

  it('refuses a bundle without them', () => {
    expect(() => check(`${FEED} public-key`)).toThrow('lacks the update or sign-in settings')
  })

  it('refuses a bundle that carries Google credentials', () => {
    for (const credential of ['GOCSPX-example', '123-example.apps.googleusercontent.com']) {
      expect(() => check(`${SETTINGS} ${credential}`)).toThrow('contains Google credentials')
    }
  })
})
