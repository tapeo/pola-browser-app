import { safeStorage } from 'electron'

let memoryTokens: string | null = null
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

export function storeTokens(plain: string): string | null {
  memoryTokens = plain
  cachedPlain = plain
  if (!isSecureStorageAvailable()) {
    cachedBlob = null
    return null
  }
  const encrypted = safeStorage.encryptString(plain).toString('base64')
  cachedBlob = encrypted
  return encrypted
}

export function readTokens(blob: string | null): string | null {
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
  return memoryTokens
}

export function forgetTokens(): void {
  memoryTokens = null
  cachedBlob = null
  cachedPlain = null
}
