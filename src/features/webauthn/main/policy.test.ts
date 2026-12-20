import { describe, expect, it } from 'vitest'
import type { WebAuthnPublicKeyPayload } from '../shared/contract'
import { decideWebAuthnRequest, resolvePlatformMatch, type PolicyInput } from './policy'

const publicKey = (overrides: Partial<WebAuthnPublicKeyPayload> = {}): WebAuthnPublicKeyPayload => ({
  challenge: 'AAAA',
  ...overrides
})

const input = (overrides: Partial<PolicyInput> = {}): PolicyInput => ({
  op: 'get',
  origin: 'https://example.com',
  topOrigin: 'https://example.com',
  publicKey: publicKey(),
  ...overrides
})

describe('decideWebAuthnRequest', () => {
  it('routes the App Store Connect cross-origin iframe to the native addon', () => {
    const decision = decideWebAuthnRequest({
      op: 'get',
      origin: 'https://idmsa.apple.com',
      topOrigin: 'https://appstoreconnect.apple.com',
      publicKey: publicKey({
        rpId: 'apple.com',
        allowCredentials: [{ id: 'QVbUFRZmiAZxElbC0CKP7zL_RGE', transports: ['usb', 'nfc'] }],
        extensions: { largeBlob: { read: true } }
      })
    })
    expect(decision.action).toBe('native-if-platform-match')
    if (decision.action === 'native-if-platform-match') {
      expect(decision.request.rpId).toBe('apple.com')
      expect(decision.request.crossOrigin).toBe(true)
      expect(decision.request.topOrigin).toBe('https://appstoreconnect.apple.com')
      expect(decision.request.largeBlobRead).toBe(true)
      expect(decision.request.allowCredentials).toEqual(['QVbUFRZmiAZxElbC0CKP7zL_RGE'])
    }
  })

  it('defaults the relying party to the document host on same-origin requests', () => {
    const decision = decideWebAuthnRequest(input())
    expect(decision.action).toBe('native')
    if (decision.action === 'native') {
      expect(decision.request.rpId).toBe('example.com')
      expect(decision.request.crossOrigin).toBe(false)
      expect(decision.request.userVerification).toBe('preferred')
      expect(decision.request.attestation).toBe('none')
    }
  })

  it('routes related subdomains to the native addon for the parent relying party', () => {
    const decision = decideWebAuthnRequest(input({ publicKey: publicKey({ rpId: 'example.com' }) }))
    expect(decision.action).toBe('native')
  })

  it('passes through non-https origins except localhost and 127.0.0.1', () => {
    expect(decideWebAuthnRequest(input({ origin: 'http://example.com', topOrigin: 'http://example.com' })).action).toBe('passthrough')
    expect(decideWebAuthnRequest(input({ origin: 'http://localhost:3000', topOrigin: 'http://localhost:3000' })).action).toBe('native')
    expect(decideWebAuthnRequest(input({ origin: 'http://127.0.0.1:3000', topOrigin: 'http://127.0.0.1:3000' })).action).toBe('native')
  })

  it('passes through opaque or malformed origins', () => {
    expect(decideWebAuthnRequest(input({ origin: 'null', topOrigin: 'null' })).action).toBe('passthrough')
    expect(decideWebAuthnRequest(input({ topOrigin: '' })).action).toBe('passthrough')
  })

  it('passes through related-origin requests for another domain', () => {
    const decision = decideWebAuthnRequest(input({ publicKey: publicKey({ rpId: 'other.com' }) }))
    expect(decision.action).toBe('passthrough')
  })

  it('rejects public suffixes and IP addresses as relying party', () => {
    const suffix = decideWebAuthnRequest(input({ publicKey: publicKey({ rpId: 'com' }) }))
    expect(suffix.action).toBe('error')
    if (suffix.action === 'error') {
      expect(suffix.error.name).toBe('SecurityError')
    }
    const ip = decideWebAuthnRequest(input({ origin: 'https://127.0.0.1', topOrigin: 'https://127.0.0.1', publicKey: publicKey({ rpId: '127.0.0.1' }) }))
    expect(ip.action).toBe('error')
  })

  it('allows localhost as relying party on local http origins', () => {
    const decision = decideWebAuthnRequest(
      input({ origin: 'http://localhost:3000', topOrigin: 'http://localhost:3000', publicKey: publicKey({ rpId: 'localhost' }) })
    )
    expect(decision.action).toBe('native')
  })

  it('passes through cross-platform registration requests', () => {
    const decision = decideWebAuthnRequest(
      input({
        op: 'create',
        publicKey: publicKey({
          authenticatorAttachment: 'cross-platform',
          user: { id: 'dXNlcg', name: 'user', displayName: 'User' }
        })
      })
    )
    expect(decision.action).toBe('passthrough')
  })

  it('passes through security-key-only hints', () => {
    const decision = decideWebAuthnRequest(input({ publicKey: publicKey({ hints: ['security-key'] }) }))
    expect(decision.action).toBe('passthrough')
  })

  it('probes platform credentials for credential lists that only allow cross-platform transports', () => {
    const securityKey = decideWebAuthnRequest(
      input({ publicKey: publicKey({ allowCredentials: [{ id: 'AAAA', transports: ['usb'] }] }) })
    )
    expect(securityKey.action).toBe('native-if-platform-match')
    const platform = decideWebAuthnRequest(
      input({ publicKey: publicKey({ allowCredentials: [{ id: 'AAAA', transports: ['internal'] }] }) })
    )
    expect(platform.action).toBe('native')
    const unknown = decideWebAuthnRequest(input({ publicKey: publicKey({ allowCredentials: [{ id: 'AAAA' }] }) }))
    expect(unknown.action).toBe('native')
  })

  it('keeps native routing when a credential accepts platform or cross-platform transports', () => {
    const decision = decideWebAuthnRequest(
      input({
        publicKey: publicKey({
          allowCredentials: [
            { id: 'AAAA', transports: ['usb', 'nfc'] },
            { id: 'BBBB', transports: ['internal'] }
          ]
        })
      })
    )
    expect(decision.action).toBe('native')
  })

  it('lets security-key hints win over transports', () => {
    const decision = decideWebAuthnRequest(
      input({
        publicKey: publicKey({
          hints: ['security-key'],
          allowCredentials: [{ id: 'AAAA', transports: ['usb', 'nfc'] }]
        })
      })
    )
    expect(decision.action).toBe('passthrough')
  })

  it('checks for a missing challenge before probing platform credentials', () => {
    const decision = decideWebAuthnRequest(
      input({
        publicKey: publicKey({
          challenge: '',
          allowCredentials: [{ id: 'AAAA', transports: ['usb', 'nfc'] }]
        })
      })
    )
    expect(decision.action).toBe('error')
    if (decision.action === 'error') {
      expect(decision.error.name).toBe('TypeError')
    }
  })

  it('requires user id for registration', () => {
    const decision = decideWebAuthnRequest(input({ op: 'create' }))
    expect(decision.action).toBe('error')
    if (decision.action === 'error') {
      expect(decision.error.name).toBe('TypeError')
    }
  })

  it('maps options and extensions for registration', () => {
    const decision = decideWebAuthnRequest(
      input({
        op: 'create',
        publicKey: publicKey({
          user: { id: 'dXNlcg', name: 'user', displayName: 'User' },
          excludeCredentials: [{ id: 'AAAA' }],
          userVerification: 'required',
          attestation: 'direct',
          extensions: { credProps: true, largeBlob: { support: true } }
        })
      })
    )
    expect(decision.action).toBe('native')
    if (decision.action === 'native') {
      expect(decision.request.excludeCredentials).toEqual(['AAAA'])
      expect(decision.request.userVerification).toBe('required')
      expect(decision.request.attestation).toBe('direct')
      expect(decision.request.largeBlobSupport).toBe(true)
      expect(decision.request.userId).toBe('dXNlcg')
      expect(decision.request.userName).toBe('user')
      expect(decision.request.userDisplayName).toBe('User')
    }
  })
})

describe('resolvePlatformMatch', () => {
  it('routes to native when an allowed credential matches a platform credential', () => {
    expect(resolvePlatformMatch(['a-b_c'], { state: 'authorized', ids: ['a+b/c='] })).toBe('native')
    expect(resolvePlatformMatch(['a-b_c'], { state: 'authorized', ids: ['a-b_c'] })).toBe('native')
  })

  it('passes through when authorized platform credentials do not match', () => {
    expect(resolvePlatformMatch(['AAAA'], { state: 'authorized', ids: ['BBBB'] })).toBe('passthrough')
  })

  it('passes through when the authorized list is empty', () => {
    expect(resolvePlatformMatch(['AAAA'], { state: 'authorized', ids: [] })).toBe('passthrough')
    expect(resolvePlatformMatch([], { state: 'authorized', ids: ['AAAA'] })).toBe('passthrough')
  })

  it('routes to native when the platform credential list is unavailable', () => {
    expect(resolvePlatformMatch(['AAAA'], { state: 'denied', ids: [] })).toBe('native')
    expect(resolvePlatformMatch(['AAAA'], { state: 'notDetermined', ids: [] })).toBe('native')
    expect(resolvePlatformMatch(['AAAA'], { state: 'unsupported', ids: [] })).toBe('native')
  })
})
