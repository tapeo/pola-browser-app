import { describe, expect, it } from 'vitest'
import { addressDisplay, displayUrl, isWebUrl, resolveAddress, resolveInput, searchHomeUrl, siteKey, siteLabel, urlHost, urlOrigin } from '@/shared/common/url'

describe('resolveInput', () => {
  it('keeps urls with scheme', () => {
    expect(resolveInput('https://example.com/a', 'google', '')).toBe('https://example.com/a')
    expect(resolveInput('about:blank', 'google', '')).toBe('about:blank')
  })
  it('adds https to hosts', () => {
    expect(resolveInput('example.com/path', 'google', '')).toBe('https://example.com/path')
  })
  it('adds http to localhost', () => {
    expect(resolveInput('localhost:3000', 'google', '')).toBe('http://localhost:3000')
  })
  it('searches plain text', () => {
    expect(resolveInput('pola browser', 'duckduckgo', '')).toBe('https://duckduckgo.com/?q=pola%20browser')
    expect(resolveInput('ciao mondo', 'custom', 'https://s.example/?q=%s')).toBe('https://s.example/?q=ciao%20mondo')
  })
  it('returns null for empty input', () => {
    expect(resolveInput('   ', 'google', '')).toBeNull()
  })
})

describe('resolveAddress', () => {
  it('normalizes addresses with scheme, hosts and localhost', () => {
    expect(resolveAddress('https://example.com/a')).toBe('https://example.com/a')
    expect(resolveAddress('https://a.com')).toBe('https://a.com/')
    expect(resolveAddress('example.com/path')).toBe('https://example.com/path')
    expect(resolveAddress('localhost:3000')).toBe('http://localhost:3000/')
    expect(resolveAddress('about:blank')).toBe('about:blank')
  })
  it('rejects empty and search text', () => {
    expect(resolveAddress('')).toBeNull()
    expect(resolveAddress('   ')).toBeNull()
    expect(resolveAddress('pola browser')).toBeNull()
  })
})

describe('searchHomeUrl', () => {
  it('returns the engine home page', () => {
    expect(searchHomeUrl('google', '')).toBe('https://www.google.com/')
    expect(searchHomeUrl('duckduckgo', '')).toBe('https://duckduckgo.com/')
    expect(searchHomeUrl('bing', '')).toBe('https://www.bing.com/')
  })
  it('uses the custom engine origin and falls back to google', () => {
    expect(searchHomeUrl('custom', 'https://s.example/search?q=%s')).toBe('https://s.example/')
    expect(searchHomeUrl('custom', '')).toBe('https://www.google.com/')
    expect(searchHomeUrl('unknown', '')).toBe('https://www.google.com/')
  })
})

describe('displayUrl', () => {
  it('shows host and path', () => {
    expect(displayUrl('https://www.example.com/path?x=1')).toBe('www.example.com/path?x=1')
  })
})

describe('addressDisplay', () => {
  it('splits the host into muted subdomain and main domain', () => {
    expect(addressDisplay('https://hearth-vps.taila58273.ts.net/')).toMatchObject({
      subdomain: 'hearth-vps',
      domain: 'taila58273.ts.net',
      insecure: false
    })
    expect(addressDisplay('https://accounts.google.com.login-secure.xyz/path?x=1')).toMatchObject({
      subdomain: 'accounts.google.com',
      domain: 'login-secure.xyz',
      insecure: false,
      full: 'https://accounts.google.com.login-secure.xyz/path?x=1'
    })
    expect(addressDisplay('https://www.example.com:8443/path')).toMatchObject({
      subdomain: 'www',
      domain: 'example.com:8443'
    })
    expect(addressDisplay('https://xn--pple-43d.com/login')).toMatchObject({
      subdomain: '',
      domain: 'xn--pple-43d.com'
    })
  })

  it('flags http pages except localhost and local addresses', () => {
    expect(addressDisplay('http://example.com').insecure).toBe(true)
    expect(addressDisplay('http://localhost:3000').insecure).toBe(false)
    expect(addressDisplay('http://127.0.0.1:3000').insecure).toBe(false)
    expect(addressDisplay('http://10.0.0.5').insecure).toBe(false)
    expect(addressDisplay('http://172.16.0.1').insecure).toBe(false)
    expect(addressDisplay('http://172.32.0.1').insecure).toBe(true)
    expect(addressDisplay('http://192.168.1.4').insecure).toBe(false)
    expect(addressDisplay('http://[::1]:3000').insecure).toBe(false)
    expect(addressDisplay('http://[fe80::1]').insecure).toBe(false)
  })

  it('shows non-web addresses as they are', () => {
    expect(addressDisplay('about:blank')).toMatchObject({
      subdomain: '',
      domain: 'about:blank',
      insecure: false
    })
    expect(addressDisplay('file:///tmp/page.html')).toMatchObject({
      domain: 'file:///tmp/page.html'
    })
  })
})

describe('siteLabel', () => {
  it('shows the domain without www', () => {
    expect(siteLabel('https://www.example.com/path?x=1')).toBe('example.com')
    expect(siteLabel('https://sub.example.com:8443/path')).toBe('sub.example.com:8443')
    expect(siteLabel('http://example.com')).toBe('example.com')
  })
  it('returns empty for urls without a host', () => {
    expect(siteLabel('')).toBe('')
    expect(siteLabel('about:blank')).toBe('')
    expect(siteLabel('not a url')).toBe('')
  })
})

describe('isWebUrl', () => {
  it('accepts http and https urls with a host', () => {
    expect(isWebUrl('https://www.netflix.com/watch/1')).toBe(true)
    expect(isWebUrl('http://localhost:3000/page')).toBe(true)
  })
  it('rejects internal, file and malformed urls', () => {
    expect(isWebUrl('pola-drm://warning/')).toBe(false)
    expect(isWebUrl('pola://newtab')).toBe(false)
    expect(isWebUrl('file:///tmp/page.html')).toBe(false)
    expect(isWebUrl('about:blank')).toBe(false)
    expect(isWebUrl('not a url')).toBe(false)
  })
})

describe('urlOrigin', () => {
  it('returns the http origin with port', () => {
    expect(urlOrigin('https://meet.google.com/abc?x=1#y')).toBe('https://meet.google.com')
    expect(urlOrigin('http://localhost:3000/page')).toBe('http://localhost:3000')
  })
  it('rejects non-web and malformed urls', () => {
    expect(urlOrigin('about:blank')).toBe('')
    expect(urlOrigin('file:///tmp/page.html')).toBe('')
    expect(urlOrigin('not a url')).toBe('')
    expect(urlOrigin('')).toBe('')
  })
})

describe('urlHost', () => {
  it('keeps www and the port of web urls', () => {
    expect(urlHost('https://www.google.com/search?q=eee')).toBe('www.google.com')
    expect(urlHost('http://127.0.0.1:3000/page')).toBe('127.0.0.1:3000')
  })
  it('rejects non-web and malformed urls', () => {
    expect(urlHost('about:blank')).toBe('')
    expect(urlHost('not a url')).toBe('')
  })
})

describe('siteKey', () => {
  it('is the exact host without www, with the port', () => {
    expect(siteKey('https://www.Example.com/a?b=1')).toBe('example.com')
    expect(siteKey('https://mail.example.com/')).toBe('mail.example.com')
    expect(siteKey('http://localhost:3000/x')).toBe('localhost:3000')
    expect(siteKey('file:///tmp/a.html')).toBe('')
    expect(siteKey('not a url')).toBe('')
  })
})
