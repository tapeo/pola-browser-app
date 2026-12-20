import type {
  WebAuthnBridgeCancel,
  WebAuthnBridgePerform,
  WebAuthnCredentialPayload,
  WebAuthnPerformPayload,
  WebAuthnPerformResult,
  WebAuthnPublicKeyPayload
} from '../shared/contract'

interface ShimAbortSignal {
  aborted: boolean
  addEventListener(type: 'abort', listener: () => void, options?: { once?: boolean }): void
  removeEventListener(type: 'abort', listener: () => void): void
}

interface ShimDescriptor {
  id?: unknown
  transports?: unknown
  type?: unknown
}

interface ShimPublicKeyOptions {
  rpId?: string
  challenge?: unknown
  allowCredentials?: ShimDescriptor[]
  excludeCredentials?: ShimDescriptor[]
  user?: { id?: unknown; name?: string; displayName?: string }
  extensions?: {
    largeBlob?: { read?: unknown; write?: unknown; support?: unknown }
    credProps?: unknown
  } | null
  userVerification?: string
  attestation?: string
  authenticatorAttachment?: string
  hints?: string[]
}

interface ShimCredentialOptions {
  publicKey?: ShimPublicKeyOptions | null
  mediation?: string
  signal?: ShimAbortSignal
}

interface ShimCredentialsContainer {
  get?: (this: unknown, options?: ShimCredentialOptions) => Promise<unknown>
  create?: (this: unknown, options?: ShimCredentialOptions) => Promise<unknown>
}

interface ShimPublicKeyCredentialConstructor {
  prototype: object
  isUserVerifyingPlatformAuthenticatorAvailable?: () => Promise<boolean>
  isConditionalMediationAvailable?: () => Promise<boolean>
  getClientCapabilities?: () => Promise<Record<string, unknown>>
}

interface ShimResponseConstructor {
  prototype: object
}

interface ShimScope {
  navigator?: { credentials?: object }
  document?: { hasFocus(): boolean }
  DOMException: new (message: string, name?: string) => Error
  PublicKeyCredential?: ShimPublicKeyCredentialConstructor
  AuthenticatorAttestationResponse?: ShimResponseConstructor
  AuthenticatorAssertionResponse?: ShimResponseConstructor
  btoa(value: string): string
  atob(value: string): string
  crypto?: { randomUUID?: () => string }
}

export function installWebAuthnShim(
  perform: WebAuthnBridgePerform,
  cancel: WebAuthnBridgeCancel,
  allowGet: boolean,
  allowCreate: boolean
): void {
  const scope = globalThis as unknown as ShimScope
  const credentials = scope.navigator?.credentials
  const credentialCtor = scope.PublicKeyCredential
  if (!credentials || !credentialCtor) {
    return
  }
  const container = Object.getPrototypeOf(credentials) as ShimCredentialsContainer | null
  if (!container) {
    return
  }
  const credentialConstructor: ShimPublicKeyCredentialConstructor = credentialCtor
  const originalGet = container.get ?? null
  const originalCreate = container.create ?? null
  let requestCounter = 0

  function makeError(name: string, message: string): Error {
    return new scope.DOMException(message, name)
  }

  function bytesToBase64Url(bytes: Uint8Array): string {
    let binary = ''
    for (let index = 0; index < bytes.length; index += 1) {
      binary += String.fromCharCode(bytes[index])
    }
    return scope.btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  }

  function toBase64Url(value: unknown): string {
    if (typeof value === 'string') {
      return value
    }
    if (value instanceof ArrayBuffer) {
      return bytesToBase64Url(new Uint8Array(value))
    }
    if (ArrayBuffer.isView(value)) {
      return bytesToBase64Url(new Uint8Array(value.buffer, value.byteOffset, value.byteLength))
    }
    return ''
  }

  function fromBase64Url(value: unknown): ArrayBuffer {
    let input = ''
    if (typeof value === 'string') {
      input = value
    }
    const base64 = input.replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64 + '==='.slice(0, (4 - (base64.length % 4)) % 4)
    const binary = scope.atob(padded)
    const bytes = new Uint8Array(binary.length)
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index)
    }
    return bytes.buffer
  }

  function serializeDescriptors(value: unknown): Array<{ id: string; transports?: string[] }> | undefined {
    if (!Array.isArray(value)) {
      return undefined
    }
    const result: Array<{ id: string; transports?: string[] }> = []
    for (const item of value) {
      const descriptor = item as ShimDescriptor | null
      const entry: { id: string; transports?: string[] } = { id: toBase64Url(descriptor?.id) }
      if (descriptor && Array.isArray(descriptor.transports)) {
        entry.transports = descriptor.transports.map((transport) => String(transport))
      }
      result.push(entry)
    }
    return result
  }

  function serializeExtensions(op: string, options: ShimPublicKeyOptions): WebAuthnPublicKeyPayload['extensions'] {
    const extensions = options.extensions
    if (!extensions || typeof extensions !== 'object') {
      return undefined
    }
    const largeBlob = extensions.largeBlob
    const result: NonNullable<WebAuthnPublicKeyPayload['extensions']> = {}
    if (largeBlob && typeof largeBlob === 'object') {
      if (op === 'get') {
        const blob: { read?: boolean; write?: string } = {}
        if (largeBlob.read === true) {
          blob.read = true
        }
        if (largeBlob.write !== undefined) {
          blob.write = toBase64Url(largeBlob.write)
        }
        if (blob.read !== undefined || blob.write !== undefined) {
          result.largeBlob = blob
        }
      } else if (largeBlob.support === true) {
        result.largeBlob = { support: true }
      }
    }
    if (op === 'create' && extensions.credProps === true) {
      result.credProps = true
    }
    if (result.largeBlob === undefined && result.credProps === undefined) {
      return undefined
    }
    return result
  }

  function serializePublicKey(op: 'get' | 'create', options: ShimPublicKeyOptions): WebAuthnPublicKeyPayload {
    const payload: WebAuthnPublicKeyPayload = {
      challenge: toBase64Url(options.challenge)
    }
    if (typeof options.rpId === 'string' && options.rpId.length > 0) {
      payload.rpId = options.rpId
    }
    const allowCredentials = serializeDescriptors(options.allowCredentials)
    if (allowCredentials && allowCredentials.length > 0) {
      payload.allowCredentials = allowCredentials
    }
    if (op === 'create') {
      const excludeCredentials = serializeDescriptors(options.excludeCredentials)
      if (excludeCredentials && excludeCredentials.length > 0) {
        payload.excludeCredentials = excludeCredentials
      }
    }
    if (options.user) {
      payload.user = {
        id: toBase64Url(options.user.id),
        name: String(options.user.name ?? ''),
        displayName: String(options.user.displayName ?? options.user.name ?? '')
      }
    }
    const extensions = serializeExtensions(op, options)
    if (extensions) {
      payload.extensions = extensions
    }
    if (typeof options.userVerification === 'string') {
      payload.userVerification = options.userVerification as WebAuthnPublicKeyPayload['userVerification']
    }
    if (typeof options.attestation === 'string') {
      payload.attestation = options.attestation as WebAuthnPublicKeyPayload['attestation']
    }
    if (typeof options.authenticatorAttachment === 'string') {
      payload.authenticatorAttachment = options.authenticatorAttachment as WebAuthnPublicKeyPayload['authenticatorAttachment']
    }
    if (Array.isArray(options.hints)) {
      payload.hints = options.hints.map((hint) => String(hint))
    }
    return payload
  }

  function errorFrom(result: { error?: { name?: unknown; message?: unknown } }): Error {
    let name = 'NotAllowedError'
    let message = 'The operation either timed out or was not allowed.'
    if (typeof result.error?.name === 'string' && result.error.name.length > 0) {
      name = result.error.name
    }
    if (typeof result.error?.message === 'string' && result.error.message.length > 0) {
      message = result.error.message
    }
    return makeError(name, message)
  }

  function nextRequestId(): string {
    const uuid = scope.crypto?.randomUUID?.()
    if (typeof uuid === 'string') {
      return uuid
    }
    requestCounter += 1
    return `${requestCounter}-${Date.now()}`
  }

  function send(op: 'get' | 'create', options: ShimPublicKeyOptions, signal: ShimAbortSignal | undefined): Promise<WebAuthnPerformResult> {
    return new Promise((resolve) => {
      const id = nextRequestId()
      let settled = false
      const finish = (result: WebAuthnPerformResult) => {
        if (settled) {
          return
        }
        settled = true
        if (signal) {
          signal.removeEventListener('abort', onAbort)
        }
        resolve(result)
      }
      const onAbort = () => {
        void cancel(id).catch(() => undefined)
        finish({ status: 'error', error: { name: 'NotAllowedError', message: 'The operation was aborted.' } })
      }
      if (signal) {
        if (signal.aborted) {
          finish({ status: 'error', error: { name: 'NotAllowedError', message: 'The operation was aborted.' } })
          return
        }
        signal.addEventListener('abort', onAbort, { once: true })
      }
      const payload: WebAuthnPerformPayload = {
        id,
        op,
        publicKey: serializePublicKey(op, options)
      }
      perform(payload)
        .then((result) => finish(result))
        .catch(() => finish({ status: 'error', error: { name: 'NotAllowedError', message: 'The operation failed.' } }))
    })
  }

  function extensionResultsFor(op: 'get' | 'create', options: ShimPublicKeyOptions, credential: WebAuthnCredentialPayload): Record<string, unknown> {
    const results: Record<string, unknown> = {}
    const extensions = options.extensions
    if (!extensions || typeof extensions !== 'object') {
      return results
    }
    const largeBlob = extensions.largeBlob
    if (op === 'get') {
      if (largeBlob && typeof largeBlob === 'object' && (largeBlob.read === true || largeBlob.write !== undefined)) {
        const result: Record<string, unknown> = {}
        if (largeBlob.read === true && credential.largeBlobRead) {
          result.blob = fromBase64Url(credential.largeBlobRead)
        }
        if (largeBlob.write !== undefined) {
          result.written = false
        }
        results.largeBlob = result
      }
    } else {
      if (extensions.credProps === true) {
        results.credProps = { rk: true }
      }
      if (largeBlob && typeof largeBlob === 'object' && largeBlob.support === true) {
        results.largeBlob = { supported: Boolean(credential.largeBlobSupported) }
      }
    }
    return results
  }

  function jsonExtensionResults(results: Record<string, unknown>): Record<string, unknown> {
    const output: Record<string, unknown> = {}
    const largeBlob = results.largeBlob as Record<string, unknown> | undefined
    if (largeBlob) {
      const copy: Record<string, unknown> = {}
      if (largeBlob.blob instanceof ArrayBuffer) {
        copy.blob = toBase64Url(largeBlob.blob)
      }
      if (typeof largeBlob.written === 'boolean') {
        copy.written = largeBlob.written
      }
      if (typeof largeBlob.supported === 'boolean') {
        copy.supported = largeBlob.supported
      }
      output.largeBlob = copy
    }
    const credProps = results.credProps as { rk?: boolean } | undefined
    if (credProps) {
      output.credProps = { rk: Boolean(credProps.rk) }
    }
    return output
  }

  function defineValue(target: object, key: string, value: unknown, enumerable: boolean): void {
    Object.defineProperty(target, key, {
      value,
      enumerable,
      configurable: true,
      writable: true
    })
  }

  function pinMethod(target: object, key: string, value: unknown): void {
    try {
      Object.defineProperty(target, key, {
        value,
        enumerable: false,
        configurable: true,
        writable: false
      })
    } catch {
      try {
        defineValue(target, key, value, false)
      } catch {
        // An extension may have frozen the property; keep the prototype patch.
      }
    }
  }

  function buildAttestationResponse(credential: WebAuthnCredentialPayload): object {
    const response = Object.create(scope.AuthenticatorAttestationResponse?.prototype ?? Object.prototype) as object
    defineValue(response, 'clientDataJSON', fromBase64Url(credential.clientDataJSON), true)
    defineValue(response, 'attestationObject', fromBase64Url(credential.attestationObject), true)
    defineValue(
      response,
      'getTransports',
      function getTransports(): string[] {
        return ['internal', 'hybrid']
      },
      false
    )
    defineValue(
      response,
      'getAuthenticatorData',
      function getAuthenticatorData(): ArrayBuffer {
        return fromBase64Url(credential.authenticatorData)
      },
      false
    )
    defineValue(
      response,
      'getPublicKey',
      function getPublicKey(): ArrayBuffer | null {
        if (!credential.publicKey) {
          return null
        }
        return fromBase64Url(credential.publicKey)
      },
      false
    )
    defineValue(
      response,
      'getPublicKeyAlgorithm',
      function getPublicKeyAlgorithm(): number {
        if (typeof credential.publicKeyAlgorithm === 'number') {
          return credential.publicKeyAlgorithm
        }
        return -7
      },
      false
    )
    return response
  }

  function buildAssertionResponse(credential: WebAuthnCredentialPayload): object {
    const response = Object.create(scope.AuthenticatorAssertionResponse?.prototype ?? Object.prototype) as object
    defineValue(response, 'clientDataJSON', fromBase64Url(credential.clientDataJSON), true)
    defineValue(response, 'authenticatorData', fromBase64Url(credential.authenticatorData), true)
    defineValue(response, 'signature', fromBase64Url(credential.signature), true)
    let userHandle: ArrayBuffer | null = null
    if (credential.userHandle) {
      userHandle = fromBase64Url(credential.userHandle)
    }
    defineValue(response, 'userHandle', userHandle, true)
    return response
  }

  function buildCredential(op: 'get' | 'create', options: ShimPublicKeyOptions, credential: WebAuthnCredentialPayload): object {
    let response: object
    if (op === 'create') {
      response = buildAttestationResponse(credential)
    } else {
      response = buildAssertionResponse(credential)
    }
    const result = Object.create(credentialConstructor.prototype) as object
    let getClientExtensionResults: () => Record<string, unknown>
    if (op === 'create') {
      getClientExtensionResults = () => extensionResultsFor('create', options, credential)
    } else {
      getClientExtensionResults = () => extensionResultsFor('get', options, credential)
    }
    defineValue(result, 'id', String(credential.credentialId), true)
    defineValue(result, 'rawId', fromBase64Url(credential.credentialId), true)
    defineValue(result, 'type', 'public-key', true)
    defineValue(result, 'authenticatorAttachment', credential.attachment ?? 'platform', true)
    defineValue(result, 'response', response, true)
    defineValue(result, 'getClientExtensionResults', getClientExtensionResults, false)
    defineValue(
      result,
      'toJSON',
      function toJSON(): Record<string, unknown> {
        const output: Record<string, unknown> = {
          id: credential.credentialId,
          rawId: credential.credentialId,
          type: 'public-key',
          authenticatorAttachment: credential.attachment ?? 'platform',
          clientExtensionResults: jsonExtensionResults(getClientExtensionResults())
        }
        if (op === 'create') {
          output.response = {
            clientDataJSON: credential.clientDataJSON,
            attestationObject: credential.attestationObject,
            transports: ['internal', 'hybrid'],
            authenticatorData: credential.authenticatorData,
            publicKey: credential.publicKey,
            publicKeyAlgorithm: credential.publicKeyAlgorithm
          }
        } else {
          output.response = {
            clientDataJSON: credential.clientDataJSON,
            authenticatorData: credential.authenticatorData,
            signature: credential.signature,
            userHandle: credential.userHandle ?? null
          }
        }
        return output
      },
      false
    )
    return result
  }

  function checkFocus(): void {
    if (!scope.document || !scope.document.hasFocus()) {
      throw makeError('NotAllowedError', 'The page does not have focus.')
    }
  }

  if (originalGet) {
    const patchedGet = async function patchedGet(this: unknown, options?: ShimCredentialOptions): Promise<unknown> {
      if (!options || !options.publicKey) {
        return originalGet.call(this, options)
      }
      if (options.mediation === 'conditional') {
        return originalGet.call(this, options)
      }
      checkFocus()
      if (!allowGet) {
        throw makeError('NotAllowedError', 'WebAuthn is not allowed in this frame.')
      }
      const optionsPublicKey = options.publicKey
      const result = await send('get', optionsPublicKey, options.signal)
      if (result.status === 'passthrough') {
        return originalGet.call(this, options)
      }
      if (result.status === 'error') {
        throw errorFrom(result)
      }
      return buildCredential('get', optionsPublicKey, result.credential)
    }
    container.get = patchedGet
    pinMethod(credentials, 'get', patchedGet)
  }

  if (originalCreate) {
    const patchedCreate = async function patchedCreate(this: unknown, options?: ShimCredentialOptions): Promise<unknown> {
      if (!options || !options.publicKey) {
        return originalCreate.call(this, options)
      }
      if (options.mediation === 'conditional') {
        return originalCreate.call(this, options)
      }
      checkFocus()
      if (!allowCreate) {
        throw makeError('NotAllowedError', 'WebAuthn is not allowed in this frame.')
      }
      const optionsPublicKey = options.publicKey
      const result = await send('create', optionsPublicKey, options.signal)
      if (result.status === 'passthrough') {
        return originalCreate.call(this, options)
      }
      if (result.status === 'error') {
        throw errorFrom(result)
      }
      return buildCredential('create', optionsPublicKey, result.credential)
    }
    container.create = patchedCreate
    pinMethod(credentials, 'create', patchedCreate)
  }

  function setStatic(name: string, value: unknown): void {
    try {
      Object.defineProperty(credentialConstructor, name, {
        value,
        configurable: true,
        writable: true
      })
    } catch {
      return
    }
  }

  setStatic('isUserVerifyingPlatformAuthenticatorAvailable', function isUserVerifyingPlatformAuthenticatorAvailable(): Promise<boolean> {
    return Promise.resolve(true)
  })
  setStatic('isConditionalMediationAvailable', function isConditionalMediationAvailable(): Promise<boolean> {
    return Promise.resolve(false)
  })
  if (typeof credentialConstructor.getClientCapabilities === 'function') {
    setStatic('getClientCapabilities', function getClientCapabilities(): Promise<Record<string, unknown>> {
      return Promise.resolve({
        conditionalCreate: false,
        conditionalGet: false,
        hybridTransport: false,
        passkeyPlatformAuthenticator: true,
        relatedOrigins: false,
        signalAllAcceptedCredentials: false,
        signalCurrentUserDetails: false,
        userVerifyingPlatformAuthenticator: true
      })
    })
  }
}
