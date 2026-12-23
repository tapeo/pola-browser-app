import { describe, expect, it } from 'vitest'

import { keysForCheck, keysForRequest, mediaSystemDevices, themeLinkFromExternalRequest } from './requests'

describe('permission request keys', () => {
  it('maps media requests by media types and defaults to camera and microphone', () => {
    expect(keysForRequest('media', { mediaTypes: ['video'] })).toEqual(['camera'])
    expect(keysForRequest('media', { mediaTypes: ['audio'] })).toEqual(['microphone'])
    expect(keysForRequest('media', { mediaTypes: ['audio', 'video'] })).toEqual(['microphone', 'camera'])
    expect(keysForRequest('media', {})).toEqual(['camera', 'microphone'])
    expect(keysForRequest('display-capture', { mediaTypes: ['video'] })).toEqual(['display-capture'])
  })

  it('maps checks by media type', () => {
    expect(keysForCheck('media', { mediaType: 'video' })).toEqual(['camera'])
    expect(keysForCheck('media', { mediaType: 'audio' })).toEqual(['microphone'])
    expect(keysForCheck('media', {})).toEqual(['camera', 'microphone'])
    expect(keysForCheck('notifications', {})).toEqual(['notifications'])
    expect(keysForCheck('geolocation-approximate', {})).toEqual(['geolocation'])
    expect(keysForCheck('usb', {})).toBeNull()
  })

  it('extracts only media system devices', () => {
    expect(mediaSystemDevices(['camera', 'notifications', 'microphone'])).toEqual(['camera', 'microphone'])
    expect(mediaSystemDevices(['geolocation'])).toEqual([])
  })
})

describe('themeLinkFromExternalRequest', () => {
  const gallery = 'https://polabrowser.com/themes/fjord'

  it('returns the theme id for a theme link from the main frame of the gallery', () => {
    expect(themeLinkFromExternalRequest({ externalURL: 'pola://themes/fjord', requestingUrl: gallery, isMainFrame: true })).toBe('fjord')
  })

  it('ignores other pages, frames and links', () => {
    expect(themeLinkFromExternalRequest({ externalURL: 'pola://themes/fjord', requestingUrl: 'https://example.com/', isMainFrame: true })).toBeNull()
    expect(themeLinkFromExternalRequest({ externalURL: 'pola://themes/fjord', requestingUrl: 'https://polabrowser.com.evil.test/', isMainFrame: true })).toBeNull()
    expect(themeLinkFromExternalRequest({ externalURL: 'pola://themes/fjord', requestingUrl: gallery, isMainFrame: false })).toBeNull()
    expect(themeLinkFromExternalRequest({ externalURL: 'mailto:a@b.c', requestingUrl: gallery, isMainFrame: true })).toBeNull()
    expect(themeLinkFromExternalRequest({ externalURL: 'pola://themes/fjord?x=1', requestingUrl: gallery, isMainFrame: true })).toBeNull()
    expect(themeLinkFromExternalRequest({})).toBeNull()
    expect(themeLinkFromExternalRequest(undefined)).toBeNull()
  })
})
