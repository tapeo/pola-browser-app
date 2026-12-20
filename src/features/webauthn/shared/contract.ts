export const WEBAUTHN_PERFORM_CHANNEL = 'pola:webauthn:perform'
export const WEBAUTHN_CANCEL_CHANNEL = 'pola:webauthn:cancel'
export const WEBAUTHN_MODE_ARGUMENT = '--webauthn-mode='

export interface WebAuthnDescriptorPayload {
  id: string
  transports?: string[]
}

export interface WebAuthnLargeBlobPayload {
  read?: boolean
  write?: string
  support?: boolean
}

export interface WebAuthnExtensionsPayload {
  largeBlob?: WebAuthnLargeBlobPayload
  credProps?: boolean
}

export interface WebAuthnUserPayload {
  id: string
  name: string
  displayName: string
}

export interface WebAuthnPublicKeyPayload {
  rpId?: string
  challenge: string
  allowCredentials?: WebAuthnDescriptorPayload[]
  excludeCredentials?: WebAuthnDescriptorPayload[]
  user?: WebAuthnUserPayload
  extensions?: WebAuthnExtensionsPayload
  userVerification?: 'required' | 'preferred' | 'discouraged'
  attestation?: 'none' | 'direct' | 'indirect' | 'enterprise'
  authenticatorAttachment?: 'platform' | 'cross-platform'
  hints?: string[]
}

export interface WebAuthnPerformPayload {
  id: string
  op: 'get' | 'create'
  publicKey: WebAuthnPublicKeyPayload
}

export interface WebAuthnCredentialPayload {
  credentialId: string
  clientDataJSON: string
  authenticatorData?: string
  signature?: string
  userHandle?: string
  attestationObject?: string
  attachment?: string
  largeBlobRead?: string
  largeBlobSupported?: boolean
  publicKey?: string
  publicKeyAlgorithm?: number
}

export interface WebAuthnErrorPayload {
  name: string
  message: string
}

export type WebAuthnPerformResult =
  | { status: 'ok'; credential: WebAuthnCredentialPayload }
  | { status: 'passthrough' }
  | { status: 'error'; error: WebAuthnErrorPayload }

export type WebAuthnBridgePerform = (payload: WebAuthnPerformPayload) => Promise<WebAuthnPerformResult>

export type WebAuthnBridgeCancel = (id: string) => Promise<void>
