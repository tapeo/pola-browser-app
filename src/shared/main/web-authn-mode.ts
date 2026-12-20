import type { WebAuthnMode } from '@/shared/common/types'

let currentMode: WebAuthnMode = 'off'
let currentReason = 'not initialized'

export function setWebAuthnMode(mode: WebAuthnMode, reason: string): void {
  currentMode = mode
  currentReason = reason
}

export function getWebAuthnMode(): WebAuthnMode {
  return currentMode
}

export function getWebAuthnReason(): string {
  return currentReason
}
