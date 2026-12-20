import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { downloadToFile } from './download'
import type { FetchLike } from './feed'

const bytes = Buffer.from('pola-update-zip-bytes-content')
const sha256 = createHash('sha256').update(bytes).digest('hex')

describe('updater download', () => {
  let dir: string

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-update-dl-'))
  })

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true })
  })

  function baseOptions(fetchImpl: FetchLike, overrides: Record<string, unknown> = {}) {
    return {
      url: 'https://updates.polabrowser.com/releases/1.0.2/Pola-1.0.2-arm64-mac.zip',
      destPath: path.join(dir, 'update.zip'),
      stagingDir: dir,
      expectedSha256: sha256,
      expectedSize: bytes.length,
      fetchImpl,
      signal: new AbortController().signal,
      ...overrides
    }
  }

  it('downloads the archive, reports progress and verifies the checksum', async () => {
    const progress: number[] = []
    const fetchImpl: FetchLike = async () => new Response(new Uint8Array(bytes), { status: 200 })
    const result = await downloadToFile({
      ...baseOptions(fetchImpl),
      onProgress: (downloaded) => progress.push(downloaded)
    })
    expect(result.bytes).toBe(bytes.length)
    expect(result.sha256).toBe(sha256)
    expect(fs.readFileSync(result.path)).toEqual(bytes)
    expect(progress).toContain(bytes.length)
  })

  it('rejects a wrong checksum and removes the partial file', async () => {
    const fetchImpl: FetchLike = async () => new Response(new Uint8Array(bytes), { status: 200 })
    await expect(downloadToFile(baseOptions(fetchImpl, { expectedSha256: '0'.repeat(64) }))).rejects.toMatchObject({
      code: 'hash_mismatch'
    })
    expect(fs.existsSync(path.join(dir, 'update.zip'))).toBe(false)
  })

  it('rejects a wrong size and removes the partial file', async () => {
    const fetchImpl: FetchLike = async () => new Response(new Uint8Array(bytes), { status: 200 })
    await expect(downloadToFile(baseOptions(fetchImpl, { expectedSize: bytes.length + 10 }))).rejects.toMatchObject({
      code: 'size_mismatch'
    })
    expect(fs.existsSync(path.join(dir, 'update.zip'))).toBe(false)
  })

  it('reports HTTP errors and refused disk space', async () => {
    const failed: FetchLike = async () => new Response('', { status: 404 })
    await expect(downloadToFile(baseOptions(failed))).rejects.toMatchObject({ code: 'http_status' })

    const ok: FetchLike = async () => new Response(new Uint8Array(bytes), { status: 200 })
    await expect(downloadToFile(baseOptions(ok, { expectedSize: Number.MAX_SAFE_INTEGER / 8 }))).rejects.toMatchObject({
      code: 'disk_space'
    })
  })

  it('cancels when the signal is aborted', async () => {
    const controller = new AbortController()
    controller.abort()
    const fetchImpl: FetchLike = async () => new Response(new Uint8Array(bytes), { status: 200 })
    await expect(downloadToFile(baseOptions(fetchImpl, { signal: controller.signal }))).rejects.toMatchObject({
      code: 'cancelled'
    })
    expect(fs.existsSync(path.join(dir, 'update.zip'))).toBe(false)
  })
})
