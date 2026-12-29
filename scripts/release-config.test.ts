import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { generateKeyPairSync } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { parseCommand, requiredVariables, resolvePublicKey } from './release-config.mjs'
import { derivePublicKey } from './release-manifest.mjs'

describe('release command line', () => {
  it('releases a version from the single command, optionally as a draft', () => {
    expect(parseCommand(['1.11.0'])).toMatchObject({ command: 'release', version: '1.11.0' })
    expect(parseCommand(['1.11.0', '--draft'])).toMatchObject({
      command: 'release',
      version: '1.11.0',
      options: { draft: true }
    })
    expect(parseCommand(['--help']).command).toBe('help')
  })

  it('reads the workflow steps', () => {
    expect(parseCommand(['verify']).command).toBe('verify')
    expect(parseCommand(['build', 'linux'])).toMatchObject({ command: 'build', platform: 'linux' })
    expect(parseCommand(['publish', '--draft']).options.draft).toBe(true)
  })

  it('refuses unknown commands, platforms and options', () => {
    expect(() => parseCommand([])).toThrow('say which version')
    expect(() => parseCommand(['upload'])).toThrow('unknown command')
    expect(() => parseCommand(['1.2.0', 'extra'])).toThrow('unexpected argument')
    expect(() => parseCommand(['build'])).toThrow('which platform')
    expect(() => parseCommand(['build', 'freebsd'])).toThrow('which platform')
    expect(() => parseCommand(['build', 'mac', '--draft'])).toThrow('does not accept --draft')
    expect(() => parseCommand(['verify', 'mac'])).toThrow('unexpected argument')
    expect(() => parseCommand(['verify', '--draft'])).toThrow('does not accept --draft')
  })

  it('asks each step only for the secrets it uses', () => {
    expect(requiredVariables(parseCommand(['1.11.0']))).toEqual(['GITHUB_TOKEN'])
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
