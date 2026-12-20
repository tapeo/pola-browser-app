import { getMainWindow } from '@/features/shell/main'
import { getTabManager } from '@/features/tabs/main'
import type { IpcMainEvent, IpcMainInvokeEvent, WebContents } from 'electron'
import type { WebAuthnMode } from '@/shared/common/types'
import type { WebAuthnCredentialPayload, WebAuthnErrorPayload, WebAuthnPerformResult } from '../shared/contract'
import { webAuthnPerformSchema } from '../shared/schema'
import type { NativeWebAuthnAddon, NativeWebAuthnResult, PlatformCredentialList } from './native'
import { decideWebAuthnRequest, resolvePlatformMatch } from './policy'
import { parseAttestation } from './response'

interface ActiveRequest {
  id: string
  senderId: number
  cancel(): void
}

const PLATFORM_CREDENTIAL_TIMEOUT_MS = 2000
const PLATFORM_CREDENTIAL_STATES = new Set(['authorized', 'denied', 'notDetermined', 'unsupported'])

let mode: WebAuthnMode = 'off'
let addon: NativeWebAuthnAddon | null = null
let activeRequest: ActiveRequest | null = null

function error(name: string, message: string): WebAuthnPerformResult {
  return { status: 'error', error: { name, message } }
}

function addonError(result: NativeWebAuthnResult): WebAuthnPerformResult {
  const payload: WebAuthnErrorPayload = {
    name: 'NotAllowedError',
    message: `Apple authorization failed (${result.errorCode}): ${result.errorMessage ?? ''}`.trim()
  }
  return { status: 'error', error: payload }
}

function activeTabMatchesSender(sender: WebContents): boolean {
  const manager = getTabManager()
  const tabId = manager.findTabIdByWebContentsId(sender.id)
  if (!tabId) {
    return false
  }
  return manager.getActiveTabId() === tabId
}

function isPlatformCredentialList(value: unknown): value is PlatformCredentialList {
  if (!value || typeof value !== 'object') {
    return false
  }
  const candidate = value as { state?: unknown; ids?: unknown }
  return (
    typeof candidate.state === 'string' &&
    PLATFORM_CREDENTIAL_STATES.has(candidate.state) &&
    Array.isArray(candidate.ids) &&
    candidate.ids.every((id) => typeof id === 'string')
  )
}

async function queryPlatformCredentials(
  addonInstance: NativeWebAuthnAddon,
  rpId: string,
  requestAuthorization: boolean
): Promise<PlatformCredentialList> {
  const unsupported: PlatformCredentialList = { state: 'unsupported', ids: [] }
  const method = addonInstance.platformCredentialIds
  if (typeof method !== 'function') {
    return unsupported
  }
  let timeout: ReturnType<typeof setTimeout> | null = null
  try {
    const result = await Promise.race([
      Promise.resolve(method.call(addonInstance, rpId, requestAuthorization)),
      new Promise<PlatformCredentialList>((resolve) => {
        timeout = setTimeout(() => resolve(unsupported), PLATFORM_CREDENTIAL_TIMEOUT_MS)
      })
    ])
    return isPlatformCredentialList(result) ? result : unsupported
  } catch {
    return unsupported
  } finally {
    if (timeout) {
      clearTimeout(timeout)
    }
  }
}

function registerActive(
  sender: WebContents,
  request: ActiveRequest,
  addonInstance: NativeWebAuthnAddon,
  finish: (result: NativeWebAuthnResult) => void
): (result: NativeWebAuthnResult) => void {
  let settled = false
  const settle = (result: NativeWebAuthnResult) => {
    if (settled) {
      return
    }
    settled = true
    cleanup()
    finish(result)
  }
  const cancel = () => {
    if (settled) {
      return
    }
    settled = true
    cleanup()
    addonInstance.cancel()
    finish({ errorCode: 1001, errorMessage: 'The operation was cancelled.' })
  }
  const onNavigate = (_event: unknown, _url: string, isSameDocument: boolean, isMainFrame: boolean) => {
    if (isMainFrame && !isSameDocument) {
      request.cancel()
    }
  }
  const onDestroyed = () => {
    request.cancel()
  }
  const window = getMainWindow()
  const onWindowClosed = () => {
    request.cancel()
  }
  const cleanup = () => {
    sender.removeListener('did-start-navigation', onNavigate)
    sender.removeListener('destroyed', onDestroyed)
    window?.removeListener('closed', onWindowClosed)
    if (activeRequest === request) {
      activeRequest = null
    }
  }
  request.cancel = cancel
  activeRequest = request
  sender.on('did-start-navigation', onNavigate)
  sender.once('destroyed', onDestroyed)
  window?.once('closed', onWindowClosed)
  return (result: NativeWebAuthnResult) => settle(result)
}

function credentialForCreate(result: NativeWebAuthnResult): WebAuthnCredentialPayload | null {
  if (!result.credentialId || !result.clientDataJSON || !result.attestationObject) {
    return null
  }
  try {
    const attestation = parseAttestation(result.attestationObject)
    return {
      credentialId: result.credentialId,
      clientDataJSON: result.clientDataJSON,
      attestationObject: result.attestationObject,
      authenticatorData: attestation.authenticatorData,
      publicKey: attestation.publicKey,
      publicKeyAlgorithm: attestation.publicKeyAlgorithm,
      attachment: result.attachment ?? 'platform',
      largeBlobSupported: Boolean(result.largeBlobSupported)
    }
  } catch {
    return null
  }
}

function credentialForGet(result: NativeWebAuthnResult): WebAuthnCredentialPayload | null {
  if (!result.credentialId || !result.clientDataJSON || !result.authenticatorData || !result.signature) {
    return null
  }
  return {
    credentialId: result.credentialId,
    clientDataJSON: result.clientDataJSON,
    authenticatorData: result.authenticatorData,
    signature: result.signature,
    userHandle: result.userHandle,
    largeBlobRead: result.largeBlobRead,
    attachment: result.attachment ?? 'platform'
  }
}

export function configureNativeWebAuthn(nextMode: WebAuthnMode, nextAddon: NativeWebAuthnAddon | null): void {
  mode = nextMode
  addon = nextAddon
}

export async function handleWebAuthnPerform(event: IpcMainInvokeEvent, rawPayload: unknown): Promise<WebAuthnPerformResult> {
  if (mode !== 'native' || !addon) {
    return error('NotAllowedError', 'Native WebAuthn is not available.')
  }
  const frame = event.senderFrame
  if (!frame) {
    return error('SecurityError', 'Missing sender frame.')
  }
  const parsed = webAuthnPerformSchema.safeParse(rawPayload)
  if (!parsed.success) {
    return error('TypeError', 'Invalid WebAuthn request.')
  }
  const payload = parsed.data
  const origin = frame.origin
  const topOrigin = frame.top?.origin ?? ''
  const decision = decideWebAuthnRequest({
    op: payload.op,
    origin,
    topOrigin,
    publicKey: payload.publicKey
  })
  if (decision.action === 'error') {
    return { status: 'error', error: decision.error }
  }
  if (decision.action === 'passthrough') {
    return { status: 'passthrough' }
  }
  if (decision.action === 'native-if-platform-match') {
    const platformCredentials = await queryPlatformCredentials(
      addon,
      decision.request.rpId,
      activeTabMatchesSender(event.sender)
    )
    if (resolvePlatformMatch(decision.request.allowCredentials, platformCredentials) === 'passthrough') {
      return { status: 'passthrough' }
    }
  }
  if (!activeTabMatchesSender(event.sender)) {
    return error('NotAllowedError', 'WebAuthn is only available in the active tab.')
  }
  if (activeRequest) {
    return error('NotAllowedError', 'Another WebAuthn request is already in progress.')
  }
  const window = getMainWindow()
  if (!window || window.isDestroyed()) {
    return error('NotAllowedError', 'No browser window available.')
  }
  const request: ActiveRequest = {
    id: payload.id,
    senderId: event.sender.id,
    cancel: () => undefined
  }
  const activeAddon = addon
  const result = await new Promise<NativeWebAuthnResult>((resolve) => {
    const settle = registerActive(event.sender, request, activeAddon, resolve)
    try {
      activeAddon
        .perform({
          ...decision.request,
          windowHandle: window.getNativeWindowHandle()
        })
        .then((nativeResult) => settle(nativeResult))
        .catch((nativeError: unknown) => {
          let message = String(nativeError)
          if (nativeError instanceof Error) {
            message = nativeError.message
          }
          settle({ errorCode: 1000, errorMessage: message })
        })
    } catch (nativeError) {
      let message = String(nativeError)
      if (nativeError instanceof Error) {
        message = nativeError.message
      }
      settle({ errorCode: 1000, errorMessage: message })
    }
  })
  if (result.errorCode !== undefined) {
    return addonError(result)
  }
  if (payload.op === 'create') {
    const credential = credentialForCreate(result)
    if (!credential) {
      return error('NotAllowedError', 'Invalid registration response.')
    }
    return { status: 'ok', credential }
  }
  const credential = credentialForGet(result)
  if (!credential) {
    return error('NotAllowedError', 'Invalid assertion response.')
  }
  return { status: 'ok', credential }
}

export function handleWebAuthnCancel(event: IpcMainEvent, rawId: unknown): void {
  if (typeof rawId !== 'string' || !activeRequest) {
    return
  }
  if (activeRequest.senderId !== event.sender.id || activeRequest.id !== rawId) {
    return
  }
  activeRequest.cancel()
}
