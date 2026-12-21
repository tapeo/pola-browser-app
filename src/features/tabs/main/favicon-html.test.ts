import { describe, expect, it } from 'vitest'

import { declaredIconsFromHtml } from './favicon-html'

describe('declaredIconsFromHtml', () => {
  it('reads icon links in order and resolves relative and protocol-relative addresses', () => {
    const html = `
      <html><head>
        <link rel="icon" href="/icon.png">
        <link rel="shortcut icon" type="image/png" href="//cdn.site.test/icon.png">
        <link rel="apple-touch-icon" href="touch.png">
        <link rel="stylesheet" href="/style.css">
      </head></html>`
    expect(declaredIconsFromHtml(html, 'https://site.test/article/')).toEqual([
      'https://site.test/icon.png',
      'https://cdn.site.test/icon.png',
      'https://site.test/article/touch.png'
    ])
  })

  it('keeps raster and SVG icons and drops duplicates and unsafe urls', () => {
    const html = `
      <link rel="icon" href="data:image/png;base64,abcd">
      <link rel="icon" href="data:image/png;base64,abcd">
      <link rel="icon" href="/icon.svg">
      <link rel="icon" type="image/svg+xml" href="data:image/svg+xml,<svg/>">
      <link rel="mask-icon" href="/mask.svg">
      <link rel="icon" href="javascript:alert(1)">
      <link rel="icon" href="blob:https://site.test/1">
      <link rel="icon">`
    expect(declaredIconsFromHtml(html, 'https://site.test/')).toEqual([
      'data:image/png;base64,abcd',
      'https://site.test/icon.svg',
      'data:image/svg+xml,<svg/>'
    ])
  })

  it('handles single quotes and unquoted attribute values', () => {
    const html = `<link rel='icon' href='/a.ico'><link rel=icon href=/b.ico>`
    expect(declaredIconsFromHtml(html, 'https://site.test/')).toEqual([
      'https://site.test/a.ico',
      'https://site.test/b.ico'
    ])
  })
})
