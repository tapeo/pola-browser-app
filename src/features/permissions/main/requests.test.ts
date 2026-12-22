import { describe, expect, it } from 'vitest'

import { keysForCheck, keysForRequest, mediaSystemDevices } from './requests'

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
