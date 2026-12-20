import fs from 'node:fs'
import path from 'node:path'
import { createHash } from 'node:crypto'
import { FREE_DISK_MULTIPLIER, MIN_FREE_DISK_FLOOR_BYTES } from '../shared/constants'
import { UpdaterError } from './errors'
import { fetchHttps, type FetchLike } from './feed'

export interface DownloadOptions {
  url: string
  destPath: string
  stagingDir: string
  expectedSha256: string
  expectedSize: number
  fetchImpl: FetchLike
  signal: AbortSignal
  onProgress?: (bytesDownloaded: number, totalBytes: number) => void
}

export interface DownloadResult {
  path: string
  bytes: number
  sha256: string
}

async function ensureFreeSpace(directory: string, expectedSize: number): Promise<void> {
  const required = Math.max(expectedSize * FREE_DISK_MULTIPLIER, MIN_FREE_DISK_FLOOR_BYTES)
  try {
    const stats = await fs.promises.statfs(directory)
    const available = Number(stats.bavail) * Number(stats.bsize)
    if (Number.isFinite(available) && available < required) {
      throw new UpdaterError('disk_space')
    }
  } catch (error) {
    if (error instanceof UpdaterError) {
      throw error
    }
    // statfs is unavailable on some filesystems: do not block the download
  }
}

async function removeQuietly(filePath: string): Promise<void> {
  try {
    await fs.promises.rm(filePath, { force: true })
  } catch {
    // ignore cleanup errors
  }
}

export async function downloadToFile(options: DownloadOptions): Promise<DownloadResult> {
  await ensureFreeSpace(options.stagingDir, options.expectedSize)
  await fs.promises.mkdir(path.dirname(options.destPath), { recursive: true })
  const response = await fetchHttps(options.url, options.fetchImpl, {
    method: 'GET',
    signal: options.signal
  })
  if (response.status !== 200) {
    throw new UpdaterError('http_status', undefined, response.status)
  }
  const body = response.body
  if (!body) {
    throw new UpdaterError('unreadable')
  }
  const hash = createHash('sha256')
  let bytes = 0
  const output = fs.createWriteStream(options.destPath)
  const streamError = new Promise<never>((_, reject) => {
    output.once('error', (error) => reject(error instanceof UpdaterError ? error : new UpdaterError('install_failed', error.message)))
  })
  const reader = body.getReader()
  try {
    for (;;) {
      if (options.signal.aborted) {
        throw new UpdaterError('cancelled')
      }
      const { done, value } = await reader.read()
      if (done) {
        break
      }
      if (!value) {
        continue
      }
      const chunk = Buffer.from(value)
      bytes += chunk.length
      hash.update(chunk)
      if (!output.write(chunk)) {
        await Promise.race([
          new Promise<void>((resolve) => output.once('drain', () => resolve())),
          streamError
        ])
      }
      options.onProgress?.(bytes, options.expectedSize)
    }
    await Promise.race([
      new Promise<void>((resolve) => output.end(() => resolve())),
      streamError
    ])
  } catch (error) {
    output.destroy()
    await removeQuietly(options.destPath)
    if (error instanceof UpdaterError) {
      throw error
    }
    if (options.signal.aborted) {
      throw new UpdaterError('cancelled')
    }
    const name = error instanceof Error ? error.name : ''
    if (name === 'AbortError' || name === 'TimeoutError') {
      throw new UpdaterError('cancelled')
    }
    throw new UpdaterError('network')
  }
  const sha256 = hash.digest('hex')
  if (bytes !== options.expectedSize) {
    await removeQuietly(options.destPath)
    throw new UpdaterError('size_mismatch')
  }
  if (sha256 !== options.expectedSha256.toLowerCase()) {
    await removeQuietly(options.destPath)
    throw new UpdaterError('hash_mismatch')
  }
  return { path: options.destPath, bytes, sha256 }
}
