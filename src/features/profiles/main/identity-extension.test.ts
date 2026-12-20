import { describe, expect, it } from 'vitest'
import { buildChromeIdentity } from './identity'
import { identityExtensionManifest, identityExtensionRules } from './identity-extension'

const macIdentity = buildChromeIdentity({
  chromeVersion: '156.0.7834.12',
  platform: 'darwin',
  arch: 'arm64',
  systemVersion: '15.4.1'
})

describe('identity extension manifest', () => {
  it('loads a hidden MV3 extension with one declarativeNetRequest ruleset', () => {
    const manifest = identityExtensionManifest()
    expect(manifest.manifest_version).toBe(3)
    expect('action' in manifest).toBe(false)
    expect(manifest.permissions).toEqual(['declarativeNetRequest'])
    expect(manifest.host_permissions).toEqual([
      'https://*/*',
      'http://localhost/*',
      'http://127.0.0.1/*',
      'http://[::1]/*'
    ])
    expect(manifest.declarative_net_request.rule_resources).toEqual([
      { id: 'identity', enabled: true, path: 'rules.json' }
    ])
  })
})

describe('identity extension rules', () => {
  it('sets the Chrome client hint headers on secure origins and loopback', () => {
    const [rule] = identityExtensionRules(macIdentity)
    expect(rule.action).toEqual({
      type: 'modifyHeaders',
      requestHeaders: [
        {
          header: 'sec-ch-ua',
          operation: 'set',
          value: '"Not:A-Brand";v="8", "Chromium";v="156", "Google Chrome";v="156"'
        },
        { header: 'sec-ch-ua-mobile', operation: 'set', value: '?0' },
        { header: 'sec-ch-ua-platform', operation: 'set', value: '"macOS"' }
      ]
    })
    expect(rule.condition.resourceTypes).toContain('main_frame')
    expect(rule.condition.resourceTypes).toContain('xmlhttprequest')
    expect(rule.condition.resourceTypes).toContain('script')
    const expression = new RegExp(rule.condition.regexFilter)
    expect(expression.test('https://accounts.google.com/')).toBe(true)
    expect(expression.test('https://example.com/page')).toBe(true)
    expect(expression.test('http://localhost/')).toBe(true)
    expect(expression.test('http://localhost:8080/')).toBe(true)
    expect(expression.test('http://127.0.0.1/')).toBe(true)
    expect(expression.test('http://127.0.0.1:8080/')).toBe(true)
    expect(expression.test('http://[::1]/')).toBe(true)
    expect(expression.test('http://[::1]:8080/')).toBe(true)
    expect(expression.test('http://example.com/')).toBe(false)
    expect(expression.test('http://localhost.example.com/')).toBe(false)
    expect(expression.test('http://127.0.0.1.example.com/')).toBe(false)
    expect(expression.test('ws://example.com/')).toBe(false)
  })
})
