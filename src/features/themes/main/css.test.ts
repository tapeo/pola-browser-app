import { describe, expect, it } from 'vitest'

import { MAX_CSS_CHARS } from './tokens'
import { sanitizeThemeCss, splitCssLines } from './css'

describe('sanitizeThemeCss', () => {
  it('accepts empty css', () => {
    const blank = sanitizeThemeCss('   ')
    expect(blank.css).toBe('')
    expect(blank.issue).toBeNull()
    expect(sanitizeThemeCss('').css).toBe('')
    expect(sanitizeThemeCss('').issue).toBeNull()
  })

  it('accepts plain css and data images', () => {
    const css = ":root[data-theme-id='ember'] { color: red; background: url(data:image/png;base64,AAAA); }"
    const result = sanitizeThemeCss(css)
    expect(result.css).toContain('ember')
    expect(result.issue).toBeNull()
  })

  it('rejects blocked constructs', () => {
    expect(sanitizeThemeCss('@import url(x.css);').issue).not.toBeNull()
    expect(sanitizeThemeCss('@charset "utf-8";').issue).not.toBeNull()
    expect(sanitizeThemeCss('@namespace svg url(x);').issue).not.toBeNull()
    expect(sanitizeThemeCss('a { content: "\\\\"; }').issue).not.toBeNull()
    expect(sanitizeThemeCss('a { background: image-set(url(x) 1x); }').issue).not.toBeNull()
    expect(sanitizeThemeCss('a { background: image(url(x)); }').issue).not.toBeNull()
    expect(sanitizeThemeCss('a { width: expression(1); }').issue).not.toBeNull()
  })

  it('rejects non data urls and accepts data image urls', () => {
    expect(sanitizeThemeCss('a { background: url(https://example.com/x.png); }').issue).not.toBeNull()
    expect(sanitizeThemeCss('a { background: url("http://example.com/x.png"); }').issue).not.toBeNull()
    expect(sanitizeThemeCss('a { background: url(data:text/plain,hi); }').issue).not.toBeNull()
    expect(sanitizeThemeCss('a { background: url(data:image/png;base64,AAAA); }').issue).toBeNull()
  })

  it('accepts a data image that mentions url( inside its own argument', () => {
    const css =
      "a { background: url(\"data:image/svg+xml,%3Csvg%3E%3Crect filter='url(#n)'/%3E%3C/svg%3E\"); }"
    expect(sanitizeThemeCss(css).issue).toBeNull()
  })

  it('rejects a stray url( that is not a complete url()', () => {
    expect(sanitizeThemeCss('a { background: url(data:image/png;base64,AAAA; }').issue).not.toBeNull()
  })

  it('rejects css longer than the limit', () => {
    const longCss = 'a { color: red; }'.padEnd(MAX_CSS_CHARS + 1, ' ')
    expect(sanitizeThemeCss(longCss).issue).toBe(`css is longer than ${MAX_CSS_CHARS} characters and was ignored`)
    expect(sanitizeThemeCss(longCss).css).toBe('')
  })

  it('splits css into lines for serialization', () => {
    expect(splitCssLines("")).toEqual([])
    expect(splitCssLines("a {}\nb {}\n")).toEqual(["a {}", "b {}"])
    expect(splitCssLines("a {}\r\nb {}")).toEqual(["a {}", "b {}"])
    expect(splitCssLines("a {}\n\nb {}")).toEqual(["a {}", "", "b {}"])
  })

  it('reports the line and construct of the ignored css', () => {
    const backslash = sanitizeThemeCss("a { color: red; }\nb { content: '\\\\'; }")
    expect(backslash.issue).toBe(
      'css was ignored: line 2 contains a backslash; type the character itself instead of a CSS escape'
    )
    expect(sanitizeThemeCss('a {}\nb {}\n@import url(x);').issue).toBe(
      'css was ignored: line 3 uses @import, which is not allowed'
    )
    expect(sanitizeThemeCss('@charset "utf-8";').issue).toBe('css was ignored: line 1 uses @charset, which is not allowed')
    expect(sanitizeThemeCss('@namespace svg url(x);').issue).toBe(
      'css was ignored: line 1 uses @namespace, which is not allowed'
    )
    expect(sanitizeThemeCss('a { background: image-set(url(x) 1x); }').issue).toBe(
      'css was ignored: line 1 uses image-set(), which is not allowed'
    )
    expect(sanitizeThemeCss('a { background: image(x); }').issue).toBe('css was ignored: line 1 uses image(), which is not allowed')
    expect(sanitizeThemeCss('a { width: src(x); }').issue).toBe('css was ignored: line 1 uses src(), which is not allowed')
    expect(sanitizeThemeCss('a { width: expression(1); }').issue).toBe(
      'css was ignored: line 1 uses expression(), which is not allowed'
    )
    expect(sanitizeThemeCss('a {}\nb { background: url(https://example.com/x.png); }').issue).toBe(
      'css was ignored: line 2 has a url() that does not start with data:image/'
    )
    expect(sanitizeThemeCss('a {}\nb { background: url(data:image/png;base64,AAAA; }').issue).toBe(
      'css was ignored: line 2 has a url() that could not be read'
    )
  })
})
