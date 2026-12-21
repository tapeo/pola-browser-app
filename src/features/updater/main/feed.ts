import { createPublicKey, verify, type KeyObject } from 'node:crypto'
import type { PolaPlatform } from '@/shared/common/platform'
import { CHECK_TIMEOUT_MS, MAX_FEED_BYTES, MAX_REDIRECTS } from '../shared/constants'
import {
  envelopeSchema,
  isInRollout,
  isMinOsCompatible,
  isNewerVersion,
  manifestSchema,
  type UpdateManifest
} from '../shared/manifest'
import { t } from '@/shared/main/i18n'
import { UpdaterError } from './errors'

export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308])
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex')

export function isLoopbackHttp(url: URL): boolean {
  return url.protocol === 'http:' && (url.hostname === '127.0.0.1' || url.hostname === 'localhost')
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && (error.name === 'AbortError' || error.name === 'TimeoutError')
}

export async function fetchHttps(
  url: string,
  fetchImpl: FetchLike,
  init?: RequestInit
): Promise<Response> {
  let current: URL
  try {
    current = new URL(url)
  } catch {
    throw new UpdaterError('unreadable', t('The update URL is not valid.'))
  }
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const allowLocalHttp = process.env.POLA_E2E === '1' && isLoopbackHttp(current)
    if (current.protocol !== 'https:' && !allowLocalHttp) {
      throw new UpdaterError('insecure_url')
    }
    let response: Response
    try {
      response = await fetchImpl(current.toString(), { ...init, redirect: 'manual' })
    } catch (error) {
      if (isAbortError(error)) {
        throw new UpdaterError('cancelled')
      }
      throw new UpdaterError('network')
    }
    if (REDIRECT_STATUSES.has(response.status)) {
      const location = response.headers.get('location')
      if (!location) {
        throw new UpdaterError('unreadable', t('The update server sent an empty redirect.'))
      }
      try {
        current = new URL(location, current)
      } catch {
        throw new UpdaterError('unreadable', t('The update server sent an invalid redirect.'))
      }
      continue
    }
    return response
  }
  throw new UpdaterError('too_many_redirects')
}

export function loadPublicKey(raw: string): KeyObject {
  const trimmed = raw.trim()
  if (trimmed.includes('BEGIN PUBLIC KEY')) {
    return createPublicKey(trimmed)
  }
  const der = Buffer.from(trimmed, 'base64')
  if (der.length === 32) {
    return createPublicKey({
      key: Buffer.concat([ED25519_SPKI_PREFIX, der]),
      format: 'der',
      type: 'spki'
    })
  }
  return createPublicKey(trimmed)
}

export function verifyManifestText(text: string, publicKey: string): UpdateManifest {
  let parsedJson: unknown
  try {
    parsedJson = JSON.parse(text)
  } catch {
    throw new UpdaterError('unreadable')
  }
  const envelope = envelopeSchema.safeParse(parsedJson)
  if (!envelope.success) {
    throw new UpdaterError('unreadable')
  }
  const payloadBytes = Buffer.from(envelope.data.payload, 'base64')
  const signatureBytes = Buffer.from(envelope.data.signature, 'base64')
  if (payloadBytes.length === 0 || signatureBytes.length === 0) {
    throw new UpdaterError('invalid_signature')
  }
  let key: KeyObject
  try {
    key = loadPublicKey(publicKey)
  } catch {
    throw new UpdaterError('missing_public_key', t('This build has an invalid update signing key configured.'))
  }
  let valid = false
  try {
    valid = verify(null, payloadBytes, key, signatureBytes)
  } catch {
    valid = false
  }
  if (!valid) {
    throw new UpdaterError('invalid_signature')
  }
  let payloadJson: unknown
  try {
    payloadJson = JSON.parse(payloadBytes.toString('utf8'))
  } catch {
    throw new UpdaterError('unreadable')
  }
  const manifest = manifestSchema.safeParse(payloadJson)
  if (!manifest.success) {
    throw new UpdaterError('unreadable', t('The update manifest is not valid.'))
  }
  return manifest.data
}

export interface CheckForUpdateOptions {
  feedUrl: string
  publicKey: string
  currentVersion: string
  currentBuildVersion: number
  systemVersion: string
  rolloutBucket: number
  fetchImpl: FetchLike
  platform?: PolaPlatform
}

export type CheckOutcome =
  | { kind: 'up_to_date' }
  | { kind: 'incompatible_os'; manifest: UpdateManifest }
  | { kind: 'available'; manifest: UpdateManifest }

export async function checkForUpdate(options: CheckForUpdateOptions): Promise<CheckOutcome> {
  if (!options.feedUrl) {
    throw new UpdaterError('missing_feed_url')
  }
  if (!options.publicKey) {
    throw new UpdaterError('missing_public_key')
  }
  const response = await fetchHttps(options.feedUrl, options.fetchImpl, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(CHECK_TIMEOUT_MS)
  })
  if (response.status !== 200) {
    throw new UpdaterError('http_status', undefined, response.status)
  }
  const text = await response.text()
  if (text.length > MAX_FEED_BYTES) {
    throw new UpdaterError('unreadable', t('The update manifest is too large.'))
  }
  const manifest = verifyManifestText(text, options.publicKey)
  if (manifest.downloadMode !== 'direct') {
    throw new UpdaterError('unsupported_feature', t('This update can only be downloaded from polabrowser.com.'))
  }
  if (!isNewerVersion(manifest, options.currentVersion, options.currentBuildVersion)) {
    return { kind: 'up_to_date' }
  }
  if (!isInRollout(options.rolloutBucket, manifest.rolloutPercent)) {
    return { kind: 'up_to_date' }
  }
  if (!isMinOsCompatible(manifest, options.systemVersion, options.platform ?? 'darwin')) {
    return { kind: 'incompatible_os', manifest }
  }
  return { kind: 'available', manifest }
}
