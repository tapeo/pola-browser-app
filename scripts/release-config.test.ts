import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { generateKeyPairSync } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { parseCommand, requiredVariables, resolvePublicKey } from './release-config.mjs'
import { derivePublicKey } from './release-manifest.mjs'

describe('release command line', () => {
  it('runs the whole release without a command', () => {
    expect(parseCommand([]).command).toBe('all')
    expect(parseCommand(['--draft']).command).toBe('all')
    expect(parseCommand(['--local', '--skip-checks']).options.local).toBe(true)
  })

  it('reads the single steps', () => {
    expect(parseCommand(['verify']).command).toBe('verify')
    expect(parseCommand(['build', 'linux'])).toMatchObject({ command: 'build', platform: 'linux' })
    expect(parseCommand(['publish', '--draft']).options.draft).toBe(true)
    expect(parseCommand(['--reuse-build', '--skip-checks']).command).toBe('publish')
  })

  it('refuses unknown commands, platforms and options that a step ignores', () => {
    expect(() => parseCommand(['upload'])).toThrow('unknown command')
    expect(() => parseCommand(['build'])).toThrow('which platform')
    expect(() => parseCommand(['build', 'freebsd'])).toThrow('which platform')
    expect(() => parseCommand(['build', 'mac', '--draft'])).toThrow('does not accept --draft')
    expect(() => parseCommand(['verify', 'mac'])).toThrow('unexpected argument')
    expect(() => parseCommand(['--build-only', '--draft'])).toThrow('--build-only')
    expect(() => parseCommand(['--local', '--reuse-build'])).toThrow('--local')
    expect(() => parseCommand(['--skip-checks'])).toThrow('GitHub runs the checks')
    expect(() => parseCommand(['publish', '--local'])).toThrow('does not accept --local')
  })

  it('asks each step only for the secrets it uses', () => {
    expect(requiredVariables(parseCommand(['verify']))).toEqual(['GITHUB_TOKEN'])
    expect(requiredVariables(parseCommand(['publish']))).toEqual(['POLA_UPDATE_SIGNING_KEY', 'GITHUB_TOKEN'])
    expect(requiredVariables(parseCommand(['build', 'linux']))).toEqual(['POLA_PUSH_SERVER_URL'])
    expect(requiredVariables(parseCommand(['build', 'win']))).toEqual([
      'POLA_PUSH_SERVER_URL',
      'EVS_ACCOUNT_NAME',
      'EVS_PASSWD'
    ])
    const mac = requiredVariables(parseCommand(['build', 'mac']))
    expect(mac).toContain('APPLE_API_KEY')
    expect(mac).toContain('EVS_PASSWD')
    expect(mac).toContain('POLA_PUSH_SERVER_URL')
    expect(mac).not.toContain('POLA_UPDATE_SIGNING_KEY')
    expect(mac).not.toContain('GITHUB_TOKEN')
    expect(requiredVariables(parseCommand(['--build-only']))).not.toContain('GITHUB_TOKEN')
  })
})

describe('release update key', () => {
  let dir: string
  let privateKeyPath: string

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-config-'))
    privateKeyPath = path.join(dir, 'update-private.pem')
    const { privateKey } = generateKeyPairSync('ed25519')
    fs.writeFileSync(privateKeyPath, privateKey.export({ format: 'pem', type: 'pkcs8' }))
  })

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('takes the public key from the variable when the private key is not there', () => {
    expect(resolvePublicKey({ POLA_UPDATE_PUBLIC_KEY: 'declared' })).toBe('declared')
  })

  it('derives the public key from the private key and refuses a different variable', () => {
    const derived = derivePublicKey(privateKeyPath)
    expect(resolvePublicKey({ POLA_UPDATE_SIGNING_KEY: privateKeyPath })).toBe(derived)
    expect(() =>
      resolvePublicKey({ POLA_UPDATE_SIGNING_KEY: privateKeyPath, POLA_UPDATE_PUBLIC_KEY: 'other' })
    ).toThrow('does not belong')
    expect(() => resolvePublicKey({})).toThrow('POLA_UPDATE_PUBLIC_KEY')
  })
})
