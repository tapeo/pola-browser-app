import { describe, expect, it } from 'vitest'
import { appLinkHostsMatch, isExternalAppLink, previewHostOfUrl } from './host'

describe('link preview external app links', () => {
  it('reads http and https hostnames only', () => {
    expect(previewHostOfUrl('https://App.Foo.com:8443/x')).toBe('app.foo.com')
    expect(previewHostOfUrl('http://localhost:3000/a')).toBe('localhost')
    expect(previewHostOfUrl('about:blank')).toBeNull()
    expect(previewHostOfUrl('file:///tmp/a.html')).toBeNull()
  })

  it('ignores one leading www prefix like app tabs do', () => {
    expect(appLinkHostsMatch('foo.com', 'foo.com')).toBe(true)
    expect(appLinkHostsMatch('foo.com', 'www.foo.com')).toBe(true)
    expect(appLinkHostsMatch('www.foo.com', 'foo.com')).toBe(true)
    expect(appLinkHostsMatch('app.foo.com', 'login.foo.com')).toBe(false)
    expect(appLinkHostsMatch('foo.com', 'bar.com')).toBe(false)
  })

  it('marks links to another host as external', () => {
    expect(isExternalAppLink('https://foo.com/a', 'https://www.foo.com/b')).toBe(false)
    expect(isExternalAppLink('https://foo.com/a', 'https://bar.com/b')).toBe(true)
    expect(isExternalAppLink('https://app.foo.com/a', 'https://login.foo.com/b')).toBe(true)
    expect(isExternalAppLink('https://foo.com/a', 'about:blank')).toBe(false)
  })
})
