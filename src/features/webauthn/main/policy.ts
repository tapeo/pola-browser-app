import { parse as parseDomain } from 'tldts'
import type {
  WebAuthnDescriptorPayload,
  WebAuthnErrorPayload,
  WebAuthnPublicKeyPayload
} from '../shared/contract'
import type { PlatformCredentialList } from './native'

export interface AddonRequestOptions {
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
}

export type PolicyDecision =
  | { action: 'passthrough' }
  | { action: 'error'; error: WebAuthnErrorPayload }
  | { action: 'native'; request: AddonRequestOptions }
  | { action: 'native-if-platform-match'; request: AddonRequestOptions }

export interface PolicyInput {
  op: 'get' | 'create'
  origin: string
  topOrigin: string
  publicKey: WebAuthnPublicKeyPayload
}

const LOCAL_ORIGIN_HOSTS = new Set(['localhost', '127.0.0.1'])

function parseOrigin(origin: string): URL | null {
  try {
    return new URL(origin)
  } catch {
    return null
  }
}

function isNativeOrigin(origin: string): boolean {
  const parsed = parseOrigin(origin)
  if (!parsed) {
    return false
  }
  if (parsed.protocol === 'https:') {
    return true
  }
  if (parsed.protocol === 'http:') {
    return LOCAL_ORIGIN_HOSTS.has(parsed.hostname)
  }
  return false
}

function normalizeRpId(value: string | undefined, hostname: string): string {
  const trimmed = value?.trim().toLowerCase() ?? ''
  if (trimmed.length === 0) {
    return hostname.toLowerCase()
  }
  return trimmed.replace(/\.$/, '')
}

function isRelatedOrigin(rpId: string, hostname: string): boolean {
  const host = hostname.toLowerCase()
  if (rpId === host) {
    return false
  }
  if (host.endsWith(`.${rpId}`)) {
    return false
  }
  return true
}

function isValidRpId(rpId: string, localHttpOrigin: boolean): boolean {
  const parsed = parseDomain(rpId)
  if (parsed.isIp && !(localHttpOrigin && rpId === '127.0.0.1')) {
    return false
  }
  if (rpId === 'localhost' || rpId.endsWith('.localhost')) {
    return true
  }
  if (parsed.domain === null && parsed.publicSuffix === rpId) {
    return false
  }
  return rpId.length > 0
}

function descriptorIds(descriptors: WebAuthnDescriptorPayload[] | undefined): string[] {
  if (!descriptors) {
    return []
  }
  return descriptors.map((descriptor) => descriptor.id)
}

function descriptorsNeedCrossPlatformAuthenticator(descriptors: WebAuthnDescriptorPayload[] | undefined): boolean {
  if (!descriptors || descriptors.length === 0) {
    return false
  }
  return descriptors.every((descriptor) => {
    if (!Array.isArray(descriptor.transports)) {
      return false
    }
    return !descriptor.transports.includes('internal') && !descriptor.transports.includes('hybrid')
  })
}

function securityKeyOnlyHints(publicKey: WebAuthnPublicKeyPayload): boolean {
  const hints = publicKey.hints
  if (!Array.isArray(hints) || hints.length === 0) {
    return false
  }
  return hints.every((hint) => hint === 'security-key')
}

function error(name: string, message: string): PolicyDecision {
  return { action: 'error', error: { name, message } }
}

function buildAddonRequest(input: PolicyInput, hostname: string, rpId: string): AddonRequestOptions {
  const { op, origin, topOrigin, publicKey } = input
  const extensions = publicKey.extensions
  const largeBlob = extensions?.largeBlob
  const allowCredentials = descriptorIds(publicKey.allowCredentials)
  const excludeCredentials = descriptorIds(publicKey.excludeCredentials)
  return {
    op,
    rpId,
    challenge: publicKey.challenge,
    origin,
    topOrigin,
    crossOrigin: topOrigin !== origin,
    allowCredentials,
    excludeCredentials,
    largeBlobRead: largeBlob?.read === true,
    largeBlobSupport: largeBlob?.support === true,
    userVerification: publicKey.userVerification ?? 'preferred',
    attestation: publicKey.attestation ?? 'none',
    userName: publicKey.user?.name ?? '',
    userDisplayName: publicKey.user?.displayName ?? '',
    userId: publicKey.user?.id ?? ''
  }
}

function buildNativeDecision(input: PolicyInput, hostname: string, rpId: string): PolicyDecision {
  if (input.op === 'create') {
    if (!input.publicKey.user || input.publicKey.user.id.length === 0) {
      return error('TypeError', 'Missing user.id')
    }
  }
  return { action: 'native', request: buildAddonRequest(input, hostname, rpId) }
}

export function normalizeCredentialId(value: string): string {
  return value.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function resolvePlatformMatch(allowIds: string[], list: PlatformCredentialList): 'native' | 'passthrough' {
  if (list.state !== 'authorized') {
    return 'native'
  }
  if (allowIds.length === 0 || list.ids.length === 0) {
    return 'passthrough'
  }
  const platformIds = new Set(list.ids.map(normalizeCredentialId))
  return allowIds.some((id) => platformIds.has(normalizeCredentialId(id))) ? 'native' : 'passthrough'
}

export function decideWebAuthnRequest(input: PolicyInput): PolicyDecision {
  const originUrl = parseOrigin(input.origin)
  const topUrl = parseOrigin(input.topOrigin)
  if (!originUrl || !topUrl) {
    return { action: 'passthrough' }
  }
  if (!isNativeOrigin(input.origin) || !isNativeOrigin(input.topOrigin)) {
    return { action: 'passthrough' }
  }
  const hostname = originUrl.hostname
  const rpId = normalizeRpId(input.publicKey.rpId, hostname)
  if (isRelatedOrigin(rpId, hostname)) {
    return { action: 'passthrough' }
  }
  const localHttpOrigin = originUrl.protocol === 'http:'
  if (!isValidRpId(rpId, localHttpOrigin)) {
    return error('SecurityError', `The relying party ID ${rpId} is not valid for origin ${input.origin}`)
  }
  if (input.op === 'create' && input.publicKey.authenticatorAttachment === 'cross-platform') {
    return { action: 'passthrough' }
  }
  if (securityKeyOnlyHints(input.publicKey)) {
    return { action: 'passthrough' }
  }
  if (input.publicKey.challenge.length === 0) {
    return error('TypeError', 'Missing challenge')
  }
  if (input.op === 'get' && descriptorsNeedCrossPlatformAuthenticator(input.publicKey.allowCredentials)) {
    return { action: 'native-if-platform-match', request: buildAddonRequest(input, hostname, rpId) }
  }
  return buildNativeDecision(input, hostname, rpId)
}
