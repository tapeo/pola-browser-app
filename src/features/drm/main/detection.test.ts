import { describe, expect, it } from 'vitest'

import { buildDrmWarningUrl } from '../shared/contract'
import { parseDrmRequest, resolveDrmRequest } from './detection'

describe('parseDrmRequest', () => {
  it('accepts trimmed Widevine and PlayReady key systems', () => {
    expect(parseDrmRequest({ keySystem: ' com.widevine.alpha ' })).toEqual({ keySystem: 'com.widevine.alpha' })
    expect(parseDrmRequest({ keySystem: 'com.microsoft.playready' })).toEqual({ keySystem: 'com.microsoft.playready' })
  })

  it('rejects unsupported, malformed and oversized payloads', () => {
    expect(parseDrmRequest({ keySystem: 'org.w3.clearkey' })).toBeNull()
    expect(parseDrmRequest({ keySystem: '' })).toBeNull()
    expect(parseDrmRequest({ keySystem: 42 })).toBeNull()
    expect(parseDrmRequest({ keySystem: `com.widevine.${'a'.repeat(200)}` })).toBeNull()
    expect(parseDrmRequest(null)).toBeNull()
    expect(parseDrmRequest('com.widevine.alpha')).toBeNull()
  })
})

describe('resolveDrmRequest', () => {
  it('accepts reports from http and https pages only', () => {
    expect(resolveDrmRequest({ keySystem: 'com.widevine.alpha' }, 'https://www.netflix.com/watch/1')).toEqual({
      keySystem: 'com.widevine.alpha'
    })
    expect(resolveDrmRequest({ keySystem: 'com.widevine.alpha' }, 'http://127.0.0.1:3000/player')).toEqual({
      keySystem: 'com.widevine.alpha'
    })
  })

  it('ignores reports from internal pages and non-web schemes', () => {
    const warningUrl = buildDrmWarningUrl({
      tabId: 'tb_1',
      url: 'https://example.com',
      reason: 'key-system',
      keySystem: 'com.widevine.alpha'
    })
    expect(resolveDrmRequest({ keySystem: 'com.widevine.alpha' }, warningUrl)).toBeNull()
    expect(resolveDrmRequest({ keySystem: 'com.widevine.alpha' }, 'file:///tmp/page.html')).toBeNull()
    expect(resolveDrmRequest({ keySystem: 'com.widevine.alpha' }, 'about:blank')).toBeNull()
  })
})
