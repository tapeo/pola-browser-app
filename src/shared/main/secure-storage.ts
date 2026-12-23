import { safeStorage } from 'electron'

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

export async function isAsyncSecureStorageAvailable(): Promise<boolean> {
  try {
    const available = await safeStorage.isAsyncEncryptionAvailable()
    return available && !selectedBackendIsBasicText()
  } catch {
    return false
  }
}

export async function encryptStringSecure(plain: string): Promise<string | null> {
  if (!(await isAsyncSecureStorageAvailable())) {
    return null
  }
  try {
    const encrypted = await safeStorage.encryptStringAsync(plain)
    return encrypted.toString('base64')
  } catch {
    return null
  }
}

export async function decryptStringSecure(blob: string): Promise<string | null> {
  if (!(await isAsyncSecureStorageAvailable())) {
    return null
  }
  try {
    const result = await safeStorage.decryptStringAsync(Buffer.from(blob, 'base64'))
    return result.result
  } catch {
    return null
  }
}
