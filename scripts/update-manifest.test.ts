import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

const script = path.resolve(__dirname, 'update-manifest.mjs')

function run(args: string[], env?: Record<string, string>): { status: number; output: string } {
  const result = spawnSync(process.execPath, [script, ...args], {
    encoding: 'utf8',
    env: { ...process.env, ...(env ?? {}) }
  })
  return { status: result.status ?? 1, output: `${result.stdout ?? ''}${result.stderr ?? ''}` }
}

describe('update-manifest script', () => {
  let dir: string
  let zipPath: string
  let zipBytes: Buffer

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-manifest-'))
    zipPath = path.join(dir, 'Pola-1.0.2-arm64-mac.zip')
    zipBytes = Buffer.from('cli-test-zip-bytes')
    fs.writeFileSync(zipPath, zipBytes)
  })

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('generates a keypair, signs a payload with the zip and verifies the envelope', () => {
    const keygen = run(['keygen', '--out', dir])
    expect(keygen.status).toBe(0)
    const publicKey = keygen.output.match(/POLA_UPDATE_PUBLIC_KEY=(\S+)/)?.[1]
    expect(publicKey).toBeTruthy()
    const privatePath = path.join(dir, 'update-private.pem')
    const publicPath = path.join(dir, 'update-public.key')
    expect(fs.existsSync(privatePath)).toBe(true)
    expect(fs.existsSync(publicPath)).toBe(true)

    const payload = {
      schemaVersion: 1,
      channel: 'stable',
      version: '1.0.2',
      buildVersion: 1012,
      releasedAt: '2026-12-28T10:00:00Z',
      minMacOS: '13.0',
      rolloutPercent: 100,
      downloadMode: 'direct',
      notes: ['Built-in automatic updates'],
      downloadPageUrl: 'https://polabrowser.com/download',
      artifact: { url: 'https://example.com/placeholder.zip' }
    }
    const inputPath = path.join(dir, 'payload.json')
    const outPath = path.join(dir, 'latest.json')
    fs.writeFileSync(inputPath, JSON.stringify(payload), 'utf8')

    const signed = run([
      'sign',
      '--input',
      inputPath,
      '--zip',
      zipPath,
      '--url',
      'https://github.com/tapeo/pola-browser-app/releases/download/v1.0.2/Pola-1.0.2-arm64-mac.zip',
      '--key',
      privatePath,
      '--out',
      outPath
    ])
    expect(signed.status).toBe(0)
    const envelope = JSON.parse(fs.readFileSync(outPath, 'utf8')) as { payload: string; signature: string }
    const decoded = JSON.parse(Buffer.from(envelope.payload, 'base64').toString('utf8')) as {
      artifact: { sha256: string; size: number; url: string }
    }
    expect(decoded.artifact.sha256).toBe(createHash('sha256').update(zipBytes).digest('hex'))
    expect(decoded.artifact.size).toBe(zipBytes.length)

    const verified = run(['verify', '--input', outPath, '--public-key', publicPath])
    expect(verified.status).toBe(0)
    expect(verified.output).toContain('ok: Pola 1.0.2')

    const wrongKey = run(['verify', '--input', outPath, '--public-key', Buffer.alloc(32, 7).toString('base64')])
    expect(wrongKey.status).not.toBe(0)
  })

  it('reads the signing key and public key from the environment and rejects tampering', () => {
    const keygen = run(['keygen', '--out', dir])
    const publicKey = keygen.output.match(/POLA_UPDATE_PUBLIC_KEY=(\S+)/)?.[1]
    const payload = {
      schemaVersion: 1,
      channel: 'stable',
      version: '1.0.2',
      buildVersion: 1012,
      releasedAt: '2026-12-28T10:00:00Z',
      minMacOS: '13.0',
      rolloutPercent: 100,
      notes: [],
      artifact: {
        url: 'https://example.com/Pola-1.0.2-arm64-mac.zip',
        sha256: createHash('sha256').update(zipBytes).digest('hex'),
        size: zipBytes.length
      }
    }
    const inputPath = path.join(dir, 'payload.json')
    const outPath = path.join(dir, 'latest.json')
    fs.writeFileSync(inputPath, JSON.stringify(payload), 'utf8')
    const signed = run(['sign', '--input', inputPath, '--out', outPath], {
      POLA_UPDATE_SIGNING_KEY: fs.readFileSync(path.join(dir, 'update-private.pem'), 'utf8')
    })
    expect(signed.status).toBe(0)

    const verified = run(['verify', '--input', outPath], { POLA_UPDATE_PUBLIC_KEY: publicKey ?? '' })
    expect(verified.status).toBe(0)

    const envelope = JSON.parse(fs.readFileSync(outPath, 'utf8')) as { payload: string; signature: string }
    const tampered = JSON.parse(Buffer.from(envelope.payload, 'base64').toString('utf8')) as Record<string, unknown>
    tampered.version = '9.9.9'
    const tamperedOut = path.join(dir, 'tampered.json')
    fs.writeFileSync(
      tamperedOut,
      JSON.stringify({
        ...envelope,
        payload: Buffer.from(JSON.stringify(tampered), 'utf8').toString('base64')
      }),
      'utf8'
    )
    const rejected = run(['verify', '--input', tamperedOut], { POLA_UPDATE_PUBLIC_KEY: publicKey ?? '' })
    expect(rejected.status).not.toBe(0)
    expect(rejected.output).toContain('signature is not valid')
  })

  it('signs a Windows NSIS manifest using --artifact and minWindows', () => {
    const keygen = run(['keygen', '--out', dir])
    expect(keygen.status).toBe(0)
    const exePath = path.join(dir, 'Pola-1.0.5-x64-Setup.exe')
    const exeBytes = Buffer.from('windows-nsis-installer-bytes')
    fs.writeFileSync(exePath, exeBytes)

    const payload = {
      schemaVersion: 1,
      channel: 'stable',
      version: '1.0.5',
      buildVersion: 1015,
      releasedAt: '2026-12-28T10:00:00Z',
      minWindows: '10.0.19041',
      rolloutPercent: 100,
      downloadMode: 'direct',
      notes: ['Windows NSIS support'],
      artifact: {}
    }
    const inputPath = path.join(dir, 'win-payload.json')
    const outPath = path.join(dir, 'win-latest.json')
    fs.writeFileSync(inputPath, JSON.stringify(payload), 'utf8')

    const signed = run([
      'sign',
      '--input',
      inputPath,
      '--artifact',
      exePath,
      '--url',
      'https://github.com/tapeo/pola-browser-app/releases/download/v1.0.5/Pola-1.0.5-x64-Setup.exe',
      '--key',
      path.join(dir, 'update-private.pem'),
      '--out',
      outPath
    ])
    expect(signed.status).toBe(0)

    const verified = run(['verify', '--input', outPath, '--public-key', path.join(dir, 'update-public.key')])
    expect(verified.status).toBe(0)
    expect(verified.output).toContain('ok: Pola 1.0.5')
    expect(verified.output).toContain(createHash('sha256').update(exeBytes).digest('hex'))
  })
})
