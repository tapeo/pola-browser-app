import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renameSyncWithRetry, renameWithRetry, writeFileAtomic, writeFileAtomicSync } from './fs-atomic'

function createTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pola-fs-atomic-'))
}

function transientError() {
  const error = new Error('busy') as NodeJS.ErrnoException
  error.code = 'EBUSY'
  return error
}

describe('fs-atomic', () => {
  const dirs: string[] = []

  afterEach(() => {
    vi.restoreAllMocks()
    for (const dir of dirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })

  it('writes a file atomically without leaving the temp file', async () => {
    const dir = createTempDir()
    dirs.push(dir)
    const target = path.join(dir, 'state.json')
    await writeFileAtomic(target, 'first')
    await writeFileAtomic(target, 'second')
    expect(fs.readFileSync(target, 'utf8')).toBe('second')
    expect(fs.existsSync(`${target}.tmp`)).toBe(false)
  })

  it('writes a file atomically synchronously', () => {
    const dir = createTempDir()
    dirs.push(dir)
    const target = path.join(dir, 'keybindings.json')
    writeFileAtomicSync(target, 'first')
    writeFileAtomicSync(target, 'second')
    expect(fs.readFileSync(target, 'utf8')).toBe('second')
    expect(fs.existsSync(`${target}.tmp`)).toBe(false)
  })

  it('retries transient rename failures', async () => {
    const dir = createTempDir()
    dirs.push(dir)
    const from = path.join(dir, 'from.txt')
    const to = path.join(dir, 'to.txt')
    fs.writeFileSync(from, 'data', 'utf8')
    const original = fs.promises.rename.bind(fs.promises)
    let failures = 2
    vi.spyOn(fs.promises, 'rename').mockImplementation(async (source, target) => {
      if (failures > 0) {
        failures -= 1
        throw transientError()
      }
      await original(source, target)
    })
    await renameWithRetry(from, to)
    expect(fs.readFileSync(to, 'utf8')).toBe('data')
  })

  it('retries transient synchronous rename failures', () => {
    const dir = createTempDir()
    dirs.push(dir)
    const from = path.join(dir, 'from.txt')
    const to = path.join(dir, 'to.txt')
    fs.writeFileSync(from, 'data', 'utf8')
    const original = fs.renameSync.bind(fs)
    let failures = 1
    vi.spyOn(fs, 'renameSync').mockImplementation((source, target) => {
      if (failures > 0) {
        failures -= 1
        throw transientError()
      }
      original(source, target)
    })
    renameSyncWithRetry(from, to)
    expect(fs.readFileSync(to, 'utf8')).toBe('data')
  })

  it('does not retry non-transient errors', () => {
    const dir = createTempDir()
    dirs.push(dir)
    const missing = path.join(dir, 'missing.txt')
    const target = path.join(dir, 'target.txt')
    expect(() => renameSyncWithRetry(missing, target)).toThrow()
  })
})
