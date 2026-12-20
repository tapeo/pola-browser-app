import { createRequire } from 'node:module'
import path from 'node:path'
import { app } from 'electron'

export interface NativeWebAuthnRequest {
  op: 'get' | 'create'
  rpId: string
  challenge: string
  origin: string
  topOrigin: string
  crossOrigin: boolean
  allowCredentials: string[]
  excludeCredentials: string[]
  largeBlobRead: boolean
  largeBlobSupport: boolean
  userVerification: 'required' | 'preferred' | 'discouraged'
  attestation: 'none' | 'direct' | 'indirect' | 'enterprise'
  userName: string
  userDisplayName: string
  userId: string
  windowHandle: Buffer
}

export interface NativeWebAuthnResult {
  credentialId?: string
  clientDataJSON?: string
  authenticatorData?: string
  signature?: string
  userHandle?: string
  attestationObject?: string
  largeBlobRead?: string
  largeBlobSupported?: number | boolean
  attachment?: string
  errorCode?: number
  errorMessage?: string
}

export type PlatformCredentialAuthorizationState = 'authorized' | 'denied' | 'notDetermined' | 'unsupported'

export interface PlatformCredentialList {
  state: PlatformCredentialAuthorizationState
  ids: string[]
}

export interface NativeWebAuthnAddon {
  perform(request: NativeWebAuthnRequest): Promise<NativeWebAuthnResult>
  cancel(): void
  isSupported(): boolean
  platformCredentialIds?(rpId: string, requestAuthorization: boolean): Promise<PlatformCredentialList>
}

export interface NativeAddonLoad {
  addon: NativeWebAuthnAddon | null
  failure: string | null
}

export function resolveNativeAddonPath(): string {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, 'native', 'webauthn_native.node')
  }
  return path.join(app.getAppPath(), 'build', 'native', 'webauthn_native.node')
}

export function loadNativeWebAuthnAddon(): NativeAddonLoad {
  const addonPath = resolveNativeAddonPath()
  try {
    const nativeRequire = createRequire(path.join(app.getAppPath(), 'package.json'))
    const loaded = nativeRequire(addonPath) as Partial<NativeWebAuthnAddon>
    if (typeof loaded.perform !== 'function' || typeof loaded.cancel !== 'function' || typeof loaded.isSupported !== 'function') {
      return { addon: null, failure: `native addon ${addonPath} is missing exports` }
    }
    return { addon: loaded as NativeWebAuthnAddon, failure: null }
  } catch (error) {
    let message = String(error)
    if (error instanceof Error) {
      message = error.message
    }
    return { addon: null, failure: `native addon failed to load: ${message}` }
  }
}
