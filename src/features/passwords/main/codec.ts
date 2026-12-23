import {
  decryptStringSecure,
  encryptStringSecure,
  isAsyncSecureStorageAvailable
} from '@/shared/main/secure-storage'
import type { VaultKeyProtector } from './vault'

export const safeStorageKeyProtector: VaultKeyProtector = {
  available: () => isAsyncSecureStorageAvailable(),
  protectKey: (keyBase64) => encryptStringSecure(keyBase64),
  unprotectKey: (blob) => decryptStringSecure(blob)
}
