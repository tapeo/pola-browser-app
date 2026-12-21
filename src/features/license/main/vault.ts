import fs from 'node:fs'
import path from 'node:path'
import { app, safeStorage } from 'electron'
import { licensePlatform } from './platform'

const FALLBACK_BLOB = 'file'

let memoryKey: string | null = null
let cachedBlob: string | null = null
let cachedPlain: string | null = null

function selectedBackendIsBasicText(): boolean {
  try {
    return safeStorage.getSelectedStorageBackend() === 'basic_text'
  } catch {
    return false
  }
}

export function isSecureStorageAvailable(): boolean {
  try {
    return safeStorage.isEncryptionAvailable() && !selectedBackendIsBasicText()
  } catch {
    return false
  }
}

function fallbackFilePath(): string | null {
  if (licensePlatform !== 'linux') {
    return null
  }
  return path.join(app.getPath('userData'), 'license.key')
}

function writeFallbackFile(plain: string): boolean {
  const file = fallbackFilePath()
  if (!file) {
    return false
  }
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, plain, { encoding: 'utf8', mode: 0o600 })
  fs.chmodSync(file, 0o600)
  return true
}

function readFallbackFile(): string | null {
  const file = fallbackFilePath()
  if (!file) {
    return null
  }
  try {
    return fs.readFileSync(file, 'utf8')
  } catch {
    return null
  }
}

function removeFallbackFile(): void {
  const file = fallbackFilePath()
  if (!file) {
    return
  }
  try {
    fs.rmSync(file, { force: true })
  } catch {}
}

export function storeKey(plain: string): string | null {
  memoryKey = plain
  cachedPlain = plain
  if (!isSecureStorageAvailable()) {
    cachedBlob = null
    if (writeFallbackFile(plain)) {
      return FALLBACK_BLOB
    }
    return null
  }
  const encrypted = safeStorage.encryptString(plain).toString('base64')
  cachedBlob = encrypted
  return encrypted
}

export function readKey(blob: string | null): string | null {
  if (blob === FALLBACK_BLOB) {
    return memoryKey ?? readFallbackFile()
  }
  if (blob) {
    if (cachedBlob === blob) {
      return cachedPlain
    }
    if (isSecureStorageAvailable()) {
      try {
        const plain = safeStorage.decryptString(Buffer.from(blob, 'base64'))
        cachedBlob = blob
        cachedPlain = plain
        return plain
      } catch {
        return null
      }
    }
  }
  return memoryKey
}

export function forgetKey(): void {
  memoryKey = null
  cachedBlob = null
  cachedPlain = null
  removeFallbackFile()
}
