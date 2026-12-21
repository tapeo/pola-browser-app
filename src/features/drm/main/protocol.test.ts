import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { contentTypeFor, resolveDrmFile } from './protocol'

describe('resolveDrmFile', () => {
  it('maps the warning page and its assets to renderer files', () => {
    const root = path.resolve('/app/out/renderer')
    const indexFile = path.join(root, 'drm', 'index.html')
    const assetFile = path.join(root, 'assets', 'drm.js')
    expect(resolveDrmFile(root, '/', (candidate) => candidate === indexFile)).toBe(indexFile)
    expect(resolveDrmFile(root, '/index.html', (candidate) => candidate === indexFile)).toBe(indexFile)
    expect(resolveDrmFile(root, '/assets/drm.js', (candidate) => candidate === assetFile)).toBe(assetFile)
    const nestedAsset = path.join(root, 'drm', 'assets', 'drm.css')
    expect(resolveDrmFile(root, '/assets/drm.css', (candidate) => candidate === nestedAsset)).toBe(nestedAsset)
  })

  it('rejects traversal, encoded separators and malformed paths', () => {
    const root = path.resolve('/app/out/renderer')
    expect(resolveDrmFile(root, '/../secret', () => true)).toBeNull()
    expect(resolveDrmFile(root, '/%2e%2e/secret', () => true)).toBeNull()
    expect(resolveDrmFile(root, '/%5c..%5csecret', () => true)).toBeNull()
    expect(resolveDrmFile(root, '/bad%zz', () => true)).toBeNull()
  })
})

describe('contentTypeFor', () => {
  it('returns content types for renderer assets', () => {
    expect(contentTypeFor('index.html')).toBe('text/html; charset=utf-8')
    expect(contentTypeFor('main.js')).toBe('text/javascript; charset=utf-8')
    expect(contentTypeFor('theme.css')).toBe('text/css; charset=utf-8')
    expect(contentTypeFor('icon.svg')).toBe('image/svg+xml')
    expect(contentTypeFor('data.bin')).toBe('application/octet-stream')
  })
})
