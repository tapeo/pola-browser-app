import { safeStorage } from 'electron'

let memoryKey: string | null = null
let cachedBlob: string | null = null
let cachedPlain: string | null = null

export function isSecureStorageAvailable(): boolean {
  try {
    return safeStorage.isEncryptionAvailable()
  } catch {
    return false
  }
}

export function storeKey(plain: string): string | null {
  memoryKey = plain
  cachedPlain = plain
  if (!isSecureStorageAvailable()) {
    cachedBlob = null
    return null
  }
  const encrypted = safeStorage.encryptString(plain).toString('base64')
  cachedBlob = encrypted
  return encrypted
}

export function readKey(blob: string | null): string | null {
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
}
