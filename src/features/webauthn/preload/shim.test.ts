import { beforeEach, describe, expect, it } from 'vitest'
import type {
  WebAuthnBridgeCancel,
  WebAuthnBridgePerform,
  WebAuthnPerformPayload,
  WebAuthnPerformResult
} from '../shared/contract'
import { installWebAuthnShim } from './shim'

class FakePublicKeyCredential {
  static async isUserVerifyingPlatformAuthenticatorAvailable(): Promise<boolean> {
    return false
  }

  static async isConditionalMediationAvailable(): Promise<boolean> {
    return true
  }

  static async getClientCapabilities(): Promise<Record<string, unknown>> {
    return {}
  }
}

class FakeAuthenticatorAttestationResponse {}
class FakeAuthenticatorAssertionResponse {}

interface Container {
  get(this: unknown, options?: unknown): Promise<unknown>
  create(this: unknown, options?: unknown): Promise<unknown>
}

interface Harness {
  credentials: Container
  performCalls: WebAuthnPerformPayload[]
  cancelCalls: string[]
  originalCalls: string[]
  perform: WebAuthnBridgePerform
  cancel: WebAuthnBridgeCancel
  setFocus(value: boolean): void
  setAllowed(get: boolean, create: boolean): void
  install(): void
}

function base64(bytes: number[]): string {
  return Buffer.from(bytes).toString('base64url')
}

function harness(): Harness {
  const performCalls: WebAuthnPerformPayload[] = []
  const cancelCalls: string[] = []
  const originalCalls: string[] = []
  let focused = true
  let allowGet = true
  let allowCreate = true
  let performImpl: WebAuthnBridgePerform = async () => ({ status: 'passthrough' })

  const container: Container = {
    async get() {
      originalCalls.push('get')
      return { original: 'get' }
    },
    async create() {
      originalCalls.push('create')
      return { original: 'create' }
    }
  }
  const credentials = Object.create(container) as Container
  const globals = globalThis as unknown as Record<string, unknown>
  Object.defineProperty(globals, 'navigator', {
    value: { credentials },
    configurable: true,
    writable: true
  })
  Object.defineProperty(globals, 'document', {
    value: { hasFocus: () => focused },
    configurable: true,
    writable: true
  })
  globals.PublicKeyCredential = FakePublicKeyCredential
  globals.AuthenticatorAttestationResponse = FakeAuthenticatorAttestationResponse
  globals.AuthenticatorAssertionResponse = FakeAuthenticatorAssertionResponse

  const perform: WebAuthnBridgePerform = (payload) => {
    performCalls.push(payload)
    return performImpl(payload)
  }
  const cancel: WebAuthnBridgeCancel = async (id) => {
    cancelCalls.push(id)
  }

  return {
    credentials,
    performCalls,
    cancelCalls,
    originalCalls,
    perform,
    cancel,
    setFocus(value: boolean) {
      focused = value
    },
    setAllowed(get: boolean, create: boolean) {
      allowGet = get
      allowCreate = create
    },
    install() {
      installWebAuthnShim(perform, cancel, allowGet, allowCreate)
    },
    setPerform(next: WebAuthnBridgePerform) {
      performImpl = next
    }
  } as Harness & { setPerform(next: WebAuthnBridgePerform): void }
}

interface EditableHarness extends Harness {
  setPerform(next: WebAuthnBridgePerform): void
}

function setup(): EditableHarness {
  return harness() as EditableHarness
}

describe('installWebAuthnShim', () => {
  let current: EditableHarness

  beforeEach(() => {
    current = setup()
  })

  it('intercepts assertion requests, serializes options and rebuilds the credential', async () => {
    current.setPerform(async () => ({
      status: 'ok',
      credential: {
        credentialId: base64([1, 2, 3]),
        clientDataJSON: base64([4, 5]),
        authenticatorData: base64([6, 7]),
        signature: base64([8, 9]),
        userHandle: base64([10]),
        largeBlobRead: base64([11, 12]),
        attachment: 'platform'
      }
    }))
    current.install()
    const result = await current.credentials.get({
      publicKey: {
        rpId: 'apple.com',
        challenge: new Uint8Array([1, 2, 3]),
        allowCredentials: [{ type: 'public-key', id: new Uint8Array([9, 9]), transports: ['internal', 'hybrid'] }],
        extensions: { largeBlob: { read: true } }
      }
    })
    expect(current.performCalls).toHaveLength(1)
    const payload = current.performCalls[0]
    expect(payload.op).toBe('get')
    expect(payload.publicKey.rpId).toBe('apple.com')
    expect(payload.publicKey.challenge).toBe(base64([1, 2, 3]))
    expect(payload.publicKey.allowCredentials).toEqual([{ id: base64([9, 9]), transports: ['internal', 'hybrid'] }])
    expect(payload.publicKey.extensions).toEqual({ largeBlob: { read: true } })
    expect(typeof payload.id).toBe('string')

    const credential = result as PublicKeyCredential
    expect(credential instanceof FakePublicKeyCredential).toBe(true)
    expect(credential.id).toBe(base64([1, 2, 3]))
    expect(Array.from(new Uint8Array(credential.rawId))).toEqual([1, 2, 3])
    expect(credential.type).toBe('public-key')
    expect(credential.authenticatorAttachment).toBe('platform')
    const response = credential.response as AuthenticatorAssertionResponse
    expect(response instanceof FakeAuthenticatorAssertionResponse).toBe(true)
    expect(Array.from(new Uint8Array(response.clientDataJSON))).toEqual([4, 5])
    expect(Array.from(new Uint8Array(response.authenticatorData))).toEqual([6, 7])
    expect(Array.from(new Uint8Array(response.signature))).toEqual([8, 9])
    expect(Array.from(new Uint8Array(response.userHandle ?? new ArrayBuffer(0)))).toEqual([10])
    const extensions = credential.getClientExtensionResults()
    const largeBlob = extensions.largeBlob as { blob: ArrayBuffer }
    expect(Array.from(new Uint8Array(largeBlob.blob))).toEqual([11, 12])
    const json = credential.toJSON() as { id: string; response: { signature: string }; clientExtensionResults: { largeBlob: { blob: string } } }
    expect(json.id).toBe(base64([1, 2, 3]))
    expect(json.response.signature).toBe(base64([8, 9]))
    expect(json.clientExtensionResults.largeBlob.blob).toBe(base64([11, 12]))
    expect(await FakePublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()).toBe(true)
    expect(await FakePublicKeyCredential.isConditionalMediationAvailable()).toBe(false)
    const capabilities = await FakePublicKeyCredential.getClientCapabilities()
    expect(capabilities.passkeyPlatformAuthenticator).toBe(true)
    expect(capabilities.conditionalGet).toBe(false)
  })

  it('intercepts registration requests and exposes attestation response helpers', async () => {
    current.setPerform(async () => ({
      status: 'ok',
      credential: {
        credentialId: base64([1]),
        clientDataJSON: base64([2]),
        attestationObject: base64([3]),
        authenticatorData: base64([4]),
        publicKey: base64([5]),
        publicKeyAlgorithm: -7,
        largeBlobSupported: true
      }
    }))
    current.install()
    const result = await current.credentials.create({
      publicKey: {
        challenge: new Uint8Array([7]),
        user: { id: new Uint8Array([8, 9]), name: 'user', displayName: 'User' },
        excludeCredentials: [{ id: new Uint8Array([10]) }],
        extensions: { credProps: true, largeBlob: { support: true } }
      }
    })
    const payload = current.performCalls[0]
    expect(payload.op).toBe('create')
    expect(payload.publicKey.user).toEqual({ id: base64([8, 9]), name: 'user', displayName: 'User' })
    expect(payload.publicKey.excludeCredentials).toEqual([{ id: base64([10]) }])
    expect(payload.publicKey.extensions).toEqual({ credProps: true, largeBlob: { support: true } })
    const credential = result as PublicKeyCredential
    const response = credential.response as AuthenticatorAttestationResponse
    expect(response instanceof FakeAuthenticatorAttestationResponse).toBe(true)
    expect(response.getTransports()).toEqual(['internal', 'hybrid'])
    expect(Array.from(new Uint8Array(response.getAuthenticatorData()))).toEqual([4])
    expect(Array.from(new Uint8Array(response.getPublicKey() ?? new ArrayBuffer(0)))).toEqual([5])
    expect(response.getPublicKeyAlgorithm()).toBe(-7)
    const extensions = credential.getClientExtensionResults() as {
      credProps: { rk: boolean }
      largeBlob: { supported: boolean }
    }
    expect(extensions.credProps.rk).toBe(true)
    expect(extensions.largeBlob.supported).toBe(true)
  })

  it('delegates conditional and option-less calls to the original implementation', async () => {
    current.install()
    expect(await current.credentials.get({ mediation: 'conditional', publicKey: { challenge: new Uint8Array([1]) } })).toEqual({
      original: 'get'
    })
    expect(await current.credentials.get({})).toEqual({ original: 'get' })
    expect(await current.credentials.create({})).toEqual({ original: 'create' })
    expect(current.performCalls).toHaveLength(0)
  })

  it('calls the original implementation when the main process answers passthrough', async () => {
    current.setPerform(async () => ({ status: 'passthrough' }))
    current.install()
    expect(await current.credentials.get({ publicKey: { challenge: new Uint8Array([1]) } })).toEqual({ original: 'get' })
    expect(current.originalCalls).toEqual(['get'])
  })

  it('rejects without focus and when the frame policy denies the operation', async () => {
    current.install()
    current.setFocus(false)
    await expect(current.credentials.get({ publicKey: { challenge: new Uint8Array([1]) } })).rejects.toMatchObject({
      name: 'NotAllowedError'
    })
    expect(current.performCalls).toHaveLength(0)
    current.setFocus(true)
    current.setAllowed(false, false)
    current.install()
    await expect(current.credentials.get({ publicKey: { challenge: new Uint8Array([1]) } })).rejects.toMatchObject({
      name: 'NotAllowedError'
    })
    expect(current.performCalls).toHaveLength(0)
  })

  it('replaces and locks an extension-own credential method that shadows the prototype', async () => {
    const hijacked = async () => ({ hijacked: true })
    Object.defineProperty(current.credentials, 'get', {
      value: hijacked,
      configurable: true,
      writable: true,
      enumerable: true
    })
    current.setPerform(async () => ({
      status: 'ok',
      credential: {
        credentialId: base64([1]),
        clientDataJSON: base64([2]),
        authenticatorData: base64([3]),
        signature: base64([4])
      }
    }))
    current.install()
    const result = await current.credentials.get({ publicKey: { challenge: new Uint8Array([1]) } })
    expect(result).not.toEqual({ hijacked: true })
    expect(current.performCalls).toHaveLength(1)
    const descriptor = Object.getOwnPropertyDescriptor(current.credentials, 'get')
    expect(descriptor?.writable).toBe(false)
    expect(() => {
      ;(current.credentials as unknown as { get: unknown }).get = hijacked
    }).toThrow(TypeError)
    await expect(current.credentials.get({ publicKey: { challenge: new Uint8Array([1]) } })).resolves.toBeDefined()
    expect(current.performCalls).toHaveLength(2)
  })

  it('maps main process errors to DOMException', async () => {
    current.setPerform(async () => ({ status: 'error', error: { name: 'NotAllowedError', message: 'denied' } }))
    current.install()
    await expect(current.credentials.get({ publicKey: { challenge: new Uint8Array([1]) } })).rejects.toMatchObject({
      name: 'NotAllowedError',
      message: 'denied'
    })
  })

  it('cancels the in-flight request when the AbortSignal fires', async () => {
    let requestId = ''
    current.setPerform((payload) => {
      requestId = payload.id
      return new Promise<WebAuthnPerformResult>(() => undefined)
    })
    current.install()
    const listeners: Array<() => void> = []
    const signal = {
      aborted: false,
      addEventListener(_type: 'abort', listener: () => void) {
        listeners.push(listener)
      },
      removeEventListener(_type: 'abort', listener: () => void) {
        const index = listeners.indexOf(listener)
        if (index >= 0) {
          listeners.splice(index, 1)
        }
      }
    }
    const pending = current.credentials.get({ publicKey: { challenge: new Uint8Array([1]) }, signal })
    await Promise.resolve()
    signal.aborted = true
    for (const listener of [...listeners]) {
      listener()
    }
    await expect(pending).rejects.toMatchObject({ name: 'NotAllowedError' })
    expect(requestId.length).toBeGreaterThan(0)
    expect(current.cancelCalls).toEqual([requestId])
  })
})
