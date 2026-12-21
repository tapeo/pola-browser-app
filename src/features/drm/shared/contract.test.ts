import { describe, expect, it } from 'vitest'

import {
  DRM_SCHEME,
  buildDrmWarningUrl,
  canContinueFromWarning,
  isDrmWarningUrl,
  isUnsupportedKeySystem,
  isWebUrl,
  keySystemFamily,
  keySystemLabel,
  parseDrmWarningUrl,
  warningKeySystemLabel
} from './contract'

describe('key system detection', () => {
  it('recognizes Widevine and PlayReady families', () => {
    expect(isUnsupportedKeySystem('com.widevine.alpha')).toBe(true)
    expect(isUnsupportedKeySystem('com.widevine.alpha.experimental')).toBe(true)
    expect(isUnsupportedKeySystem('com.microsoft.playready')).toBe(true)
    expect(isUnsupportedKeySystem('com.microsoft.playready.recommendation')).toBe(true)
    expect(keySystemFamily('com.widevine.alpha')).toBe('widevine')
    expect(keySystemFamily('com.microsoft.playready')).toBe('playready')
    expect(keySystemLabel('com.widevine.alpha')).toBe('Widevine')
    expect(keySystemLabel('com.microsoft.playready.recommendation')).toBe('PlayReady')
  })

  it('ignores key systems Pola does not classify as unsupported DRM', () => {
    expect(isUnsupportedKeySystem('org.w3.clearkey')).toBe(false)
    expect(isUnsupportedKeySystem('com.apple.fps')).toBe(false)
    expect(isUnsupportedKeySystem('')).toBe(false)
    expect(keySystemFamily('com.widevine')).toBeNull()
    expect(keySystemLabel('org.w3.clearkey')).toBe('org.w3.clearkey')
  })
})

describe('web url validation', () => {
  it('accepts http and https urls with a host', () => {
    expect(isWebUrl('https://www.netflix.com/watch/123?x=1#top')).toBe(true)
    expect(isWebUrl('http://127.0.0.1:8080/page')).toBe(true)
  })

  it('rejects other schemes and broken urls', () => {
    expect(isWebUrl('pola-drm://warning/?url=https%3A%2F%2Fexample.com')).toBe(false)
    expect(isWebUrl('file:///tmp/page.html')).toBe(false)
    expect(isWebUrl('javascript:alert(1)')).toBe(false)
    expect(isWebUrl('about:blank')).toBe(false)
    expect(isWebUrl('not a url')).toBe(false)
    expect(isWebUrl('')).toBe(false)
  })
})

describe('DRM warning url', () => {
  it('round-trips a key-system warning target', () => {
    const target = {
      tabId: 'tb_1',
      url: 'https://www.netflix.com/watch/123?x=1&y=2#top',
      reason: 'key-system' as const,
      keySystem: 'com.widevine.alpha'
    }
    const built = buildDrmWarningUrl(target)
    expect(built.startsWith(`${DRM_SCHEME}://warning/?`)).toBe(true)
    expect(isDrmWarningUrl(built)).toBe(true)
    expect(parseDrmWarningUrl(built)).toEqual(target)
  })

  it('round-trips a domain warning target without a key system', () => {
    const target = {
      tabId: 'tb_2',
      url: 'https://open.spotify.com/',
      reason: 'domain' as const,
      keySystem: ''
    }
    const built = buildDrmWarningUrl(target)
    expect(built).not.toContain('keySystem=')
    expect(parseDrmWarningUrl(built)).toEqual(target)
  })

  it('rejects malformed or non-http warning urls', () => {
    expect(parseDrmWarningUrl('https://example.com/drm?url=https%3A%2F%2Fexample.com')).toBeNull()
    expect(parseDrmWarningUrl('pola-drm://other/?tabId=tb&url=https%3A%2F%2Fexample.com&reason=domain')).toBeNull()
    expect(parseDrmWarningUrl('pola-drm://warning/?tabId=tb&url=file%3A%2F%2F%2Ftmp%2Fx&reason=domain')).toBeNull()
    expect(parseDrmWarningUrl('pola-drm://warning/?tabId=tb&url=https%3A%2F%2Fexample.com&reason=unknown')).toBeNull()
    expect(parseDrmWarningUrl('pola-drm://warning/?url=https%3A%2F%2Fexample.com&reason=domain')).toBeNull()
    expect(parseDrmWarningUrl('pola-drm://warning/?tabId=tb&url=https%3A%2F%2Fexample.com&reason=key-system')).toBeNull()
    expect(
      parseDrmWarningUrl('pola-drm://warning/?tabId=tb&url=https%3A%2F%2Fexample.com&reason=key-system&keySystem=org.w3.clearkey')
    ).toBeNull()
  })

  it('labels the requested key system and only allows continue for domain warnings', () => {
    expect(warningKeySystemLabel('key-system', 'com.widevine.alpha')).toBe('Widevine')
    expect(warningKeySystemLabel('key-system', 'com.microsoft.playready')).toBe('PlayReady')
    expect(warningKeySystemLabel('domain', '')).toBeNull()
    expect(canContinueFromWarning('domain')).toBe(true)
    expect(canContinueFromWarning('key-system')).toBe(false)
  })
})
