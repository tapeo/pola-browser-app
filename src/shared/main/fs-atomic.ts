import fs from 'node:fs'

const RETRY_DELAYS_MS = [25, 50, 100, 200]
const TRANSIENT_CODES = new Set(['EPERM', 'EBUSY'])
const SYNC_WAIT_BUFFER = new Int32Array(new SharedArrayBuffer(4))

function isTransientError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) {
    return false
  }
  const code = (error as NodeJS.ErrnoException).code
  if (typeof code !== 'string') {
    return false
  }
  return TRANSIENT_CODES.has(code)
}

function waitSync(ms: number): void {
  Atomics.wait(SYNC_WAIT_BUFFER, 0, 0, ms)
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

export async function renameWithRetry(from: string, to: string): Promise<void> {
  let attempt = 0
  while (true) {
    try {
      await fs.promises.rename(from, to)
      return
    } catch (error) {
      if (!isTransientError(error) || attempt >= RETRY_DELAYS_MS.length) {
        throw error
      }
      await delay(RETRY_DELAYS_MS[attempt])
      attempt += 1
    }
  }
}

export function renameSyncWithRetry(from: string, to: string): void {
  let attempt = 0
  while (true) {
    try {
      fs.renameSync(from, to)
      return
    } catch (error) {
      if (!isTransientError(error) || attempt >= RETRY_DELAYS_MS.length) {
        throw error
      }
      waitSync(RETRY_DELAYS_MS[attempt])
      attempt += 1
    }
  }
}

export async function writeFileAtomic(filePath: string, contents: string): Promise<void> {
  const tempPath = `${filePath}.tmp`
  await fs.promises.writeFile(tempPath, contents, 'utf8')
  await renameWithRetry(tempPath, filePath)
}

export function writeFileAtomicSync(filePath: string, contents: string): void {
  const tempPath = `${filePath}.tmp`
  fs.writeFileSync(tempPath, contents, 'utf8')
  renameSyncWithRetry(tempPath, filePath)
}
