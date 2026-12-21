import { safeStorage } from 'electron'
import { isSecureStorageAvailable } from './tokens'

let memoryPassphrase: string | null = null
let cachedBlob: string | null = null
let cachedPlain: string | null = null

export function storePassphrase(plain: string): string | null {
  memoryPassphrase = plain
  cachedPlain = plain
  if (!isSecureStorageAvailable()) {
    cachedBlob = null
    return null
  }
  const encrypted = safeStorage.encryptString(plain).toString('base64')
  cachedBlob = encrypted
  return encrypted
}

export function readPassphrase(blob: string | null): string | null {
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
  return memoryPassphrase
}

export function forgetPassphrase(): void {
  memoryPassphrase = null
  cachedBlob = null
  cachedPlain = null
}
