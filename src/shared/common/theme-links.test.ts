import { describe, expect, it } from 'vitest'

import { isThemeGalleryUrl, parseThemeLink, themeInstallUrl } from './theme-links'

describe('parseThemeLink', () => {
  it('returns the id of a valid link', () => {
    expect(parseThemeLink('pola://themes/fjord')).toBe('fjord')
    expect(parseThemeLink('pola://themes/terminal-paper')).toBe('terminal-paper')
    expect(parseThemeLink('pola://themes/fjord/')).toBe('fjord')
    expect(parseThemeLink('pola://themes/a1')).toBe('a1')
  })

  it('rejects other schemes, hosts and paths', () => {
    expect(parseThemeLink('https://themes/fjord')).toBeNull()
    expect(parseThemeLink('pola://other/fjord')).toBeNull()
    expect(parseThemeLink('pola://themes')).toBeNull()
    expect(parseThemeLink('pola://themes/')).toBeNull()
    expect(parseThemeLink('pola://themes/fjord/extra')).toBeNull()
    expect(parseThemeLink('pola://themes/fjord/install.json')).toBeNull()
    expect(parseThemeLink('not a url')).toBeNull()
  })

  it('rejects query, hash, credentials and port', () => {
    expect(parseThemeLink('pola://themes/fjord?x=1')).toBeNull()
    expect(parseThemeLink('pola://themes/fjord#top')).toBeNull()
    expect(parseThemeLink('pola://user@themes/fjord')).toBeNull()
    expect(parseThemeLink('pola://themes:8080/fjord')).toBeNull()
  })

  it('rejects ids that are not valid theme ids', () => {
    expect(parseThemeLink('pola://themes/Fjord')).toBeNull()
    expect(parseThemeLink('pola://themes/-fjord')).toBeNull()
    expect(parseThemeLink('pola://themes/fjord%2F..')).toBeNull()
    expect(parseThemeLink('pola://themes/..')).toBeNull()
    expect(parseThemeLink(`pola://themes/${'a'.repeat(49)}`)).toBeNull()
  })
})

describe('isThemeGalleryUrl', () => {
  it('accepts only the gallery origin', () => {
    expect(isThemeGalleryUrl('https://polabrowser.com/themes/fjord')).toBe(true)
    expect(isThemeGalleryUrl('http://polabrowser.com/themes')).toBe(false)
    expect(isThemeGalleryUrl('https://polabrowser.com.evil.test/')).toBe(false)
    expect(isThemeGalleryUrl('https://evil.test/')).toBe(false)
    expect(isThemeGalleryUrl('')).toBe(false)
  })
})

describe('themeInstallUrl', () => {
  it('points at the install file of the gallery', () => {
    expect(themeInstallUrl('fjord')).toBe('https://polabrowser.com/themes/fjord/install.json')
  })
})
