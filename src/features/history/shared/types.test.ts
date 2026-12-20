import { describe, expect, it } from 'vitest'
import { MAX_URL_LENGTH, isRecordableUrl } from './types'

describe('isRecordableUrl', () => {
  it('accepts http and https URLs', () => {
    expect(isRecordableUrl('https://example.com/')).toBe(true)
    expect(isRecordableUrl('http://example.com/page?x=1#section')).toBe(true)
  })

  it('rejects other schemes and invalid URLs', () => {
    for (const url of [
      '',
      'not a url',
      'about:blank',
      'pola:settings',
      'chrome-extension://abc/page.html',
      'file:///tmp/page.html',
      'data:text/html,hi',
      'blob:https://example.com/abc'
    ]) {
      expect(isRecordableUrl(url)).toBe(false)
    }
  })

  it('rejects URLs longer than the limit', () => {
    const prefix = 'https://example.com/'
    expect(isRecordableUrl(prefix + 'a'.repeat(MAX_URL_LENGTH - prefix.length))).toBe(true)
    expect(isRecordableUrl(prefix + 'a'.repeat(MAX_URL_LENGTH - prefix.length + 1))).toBe(false)
  })
})
