import { describe, expect, it } from 'vitest'
import { buildChromeIdentity, chromeClientHintHeaders, lowEntropyClientHintHeaders } from './identity'

const macEnv = {
  chromeVersion: '156.0.7834.12',
  platform: 'darwin',
  arch: 'arm64',
  systemVersion: '15.4.1'
}

describe('buildChromeIdentity', () => {
  it('builds a frozen Chrome user agent and metadata', () => {
    const identity = buildChromeIdentity(macEnv)
    expect(identity.userAgent).toBe(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/156.0.0.0 Safari/537.36'
    )
    expect(identity.metadata).toEqual({
      brands: [
        { brand: 'Not:A-Brand', version: '8' },
        { brand: 'Chromium', version: '156' },
        { brand: 'Google Chrome', version: '156' }
      ],
      fullVersionList: [
        { brand: 'Not:A-Brand', version: '8.0.0.0' },
        { brand: 'Chromium', version: '156.0.7834.12' },
        { brand: 'Google Chrome', version: '156.0.7834.12' }
      ],
      platform: 'macOS',
      platformVersion: '15.4.1',
      architecture: 'arm',
      bitness: '64',
      model: '',
      formFactors: ['Desktop'],
      mobile: false,
      wow64: false
    })
  })

  it('maps Linux and Windows platforms', () => {
    const linux = buildChromeIdentity({ ...macEnv, platform: 'linux', arch: 'x64', systemVersion: '6.8.0' })
    expect(linux.userAgent).toContain('X11; Linux x86_64')
    expect(linux.metadata.platform).toBe('Linux')
    expect(linux.metadata.platformVersion).toBe('')
    expect(linux.metadata.architecture).toBe('x86')
    const windows = buildChromeIdentity({ ...macEnv, platform: 'win32', arch: 'ia32', systemVersion: '10.0' })
    expect(windows.userAgent).toContain('Windows NT 10.0; Win64; x64')
    expect(windows.metadata.platform).toBe('Windows')
    expect(windows.metadata.bitness).toBe('32')
  })
})

describe('chrome client hint headers', () => {
  it('reports the same brands as the metadata', () => {
    const headers = chromeClientHintHeaders(buildChromeIdentity(macEnv))
    expect(headers['sec-ch-ua']).toBe('"Not:A-Brand";v="8", "Chromium";v="156", "Google Chrome";v="156"')
    expect(headers['sec-ch-ua-full-version-list']).toBe(
      '"Not:A-Brand";v="8.0.0.0", "Chromium";v="156.0.7834.12", "Google Chrome";v="156.0.7834.12"'
    )
    expect(headers['sec-ch-ua-full-version']).toBe('"156.0.7834.12"')
    expect(headers['sec-ch-ua-mobile']).toBe('?0')
    expect(headers['sec-ch-ua-platform']).toBe('"macOS"')
    expect(headers['sec-ch-ua-platform-version']).toBe('"15.4.1"')
    expect(headers['sec-ch-ua-arch']).toBe('"arm"')
    expect(headers['sec-ch-ua-bitness']).toBe('"64"')
    expect(headers['sec-ch-ua-model']).toBe('""')
    expect(headers['sec-ch-ua-wow64']).toBe('?0')
    expect(headers['sec-ch-ua-form-factors']).toBe('"Desktop"')
  })

  it('exposes only low entropy headers for the identity extension', () => {
    const identity = buildChromeIdentity(macEnv)
    expect(lowEntropyClientHintHeaders(identity)).toEqual({
      'sec-ch-ua': '"Not:A-Brand";v="8", "Chromium";v="156", "Google Chrome";v="156"',
      'sec-ch-ua-mobile': '?0',
      'sec-ch-ua-platform': '"macOS"'
    })
  })
})
