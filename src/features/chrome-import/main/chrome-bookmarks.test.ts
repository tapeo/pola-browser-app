import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { loadChromeBookmarks, normalizeChromeUrl, parseChromeBookmarks } from './chrome-bookmarks'

const created: string[] = []

function tempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'chrome-bookmarks-test-'))
  created.push(dir)
  return dir
}

afterEach(() => {
  for (const dir of created.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('Chrome bookmarks', () => {
  it('parses the three roots and ignores metadata and unknown nodes', () => {
    const parsed = parseChromeBookmarks({
      roots: {
        bookmark_bar: {
          type: 'folder',
          name: 'Bookmarks bar',
          children: [
            { type: 'url', name: 'Docs', url: 'https://docs.test/' },
            {
              type: 'folder',
              name: 'Reading',
              children: [{ type: 'url', name: '  Article  ', url: 'https://article.test/x' }]
            },
            { type: 'unknown', name: 'Ignored' }
          ]
        },
        other: {
          type: 'folder',
          name: 'Altri preferiti',
          children: [{ type: 'url', name: 'Other', url: 'https://other.test/' }]
        },
        synced: {
          type: 'folder',
          name: '',
          children: [{ type: 'url', name: 'Mobile', url: 'https://mobile.test/' }]
        },
        sync_transaction_version: '7'
      }
    })
    expect(parsed.bookmarkBar).toEqual([
      { kind: 'bookmark', title: 'Docs', url: 'https://docs.test/' },
      {
        kind: 'folder',
        title: 'Reading',
        children: [{ kind: 'bookmark', title: 'Article', url: 'https://article.test/x' }]
      }
    ])
    expect(parsed.other).toEqual({
      title: 'Altri preferiti',
      children: [{ kind: 'bookmark', title: 'Other', url: 'https://other.test/' }]
    })
    expect(parsed.synced).toEqual({
      title: '',
      children: [{ kind: 'bookmark', title: 'Mobile', url: 'https://mobile.test/' }]
    })
  })

  it('normalizes web URLs, strips credentials and rejects other schemes', () => {
    expect(normalizeChromeUrl('https://user:pass@site.test/a')).toBe('https://site.test/a')
    expect(normalizeChromeUrl('http://site.test/')).toBe('http://site.test/')
    expect(normalizeChromeUrl('chrome://settings')).toBeNull()
    expect(normalizeChromeUrl('javascript:alert(1)')).toBeNull()
    expect(normalizeChromeUrl('file:///tmp/x')).toBeNull()
    expect(normalizeChromeUrl('data:text/html,x')).toBeNull()
    expect(normalizeChromeUrl('not a url')).toBeNull()
    expect(normalizeChromeUrl(undefined)).toBeNull()
  })

  it('reports missing files, invalid JSON, missing roots and excessive depth as errors', () => {
    const dir = tempDir()
    expect(loadChromeBookmarks(path.join(dir, 'absent'))).toEqual({ status: 'missing' })
    const bad = path.join(dir, 'bad')
    fs.writeFileSync(bad, '{ broken', 'utf8')
    expect(loadChromeBookmarks(bad)).toEqual({ status: 'failed' })
    const noRoots = path.join(dir, 'no-roots')
    fs.writeFileSync(noRoots, JSON.stringify({}), 'utf8')
    expect(loadChromeBookmarks(noRoots)).toEqual({ status: 'failed' })
    const big = path.join(dir, 'big')
    const handle = fs.openSync(big, 'w')
    fs.ftruncateSync(handle, 33 * 1024 * 1024)
    fs.closeSync(handle)
    expect(loadChromeBookmarks(big)).toEqual({ status: 'failed' })

    let nested: Record<string, unknown> = { type: 'url', name: 'Deep', url: 'https://deep.test/' }
    for (let index = 0; index < 70; index += 1) {
      nested = { type: 'folder', name: `F${index}`, children: [nested] }
    }
    const deep = path.join(dir, 'deep')
    fs.writeFileSync(deep, JSON.stringify({ roots: { bookmark_bar: nested } }), 'utf8')
    expect(loadChromeBookmarks(deep)).toEqual({ status: 'failed' })
  })

  it('reports denied when the Bookmarks file cannot be accessed', () => {
    const spy = vi.spyOn(fs, 'statSync').mockImplementation(() => {
      throw Object.assign(new Error('denied'), { code: 'EPERM' })
    })
    try {
      expect(loadChromeBookmarks('/blocked/Bookmarks')).toEqual({ status: 'denied' })
    } finally {
      spy.mockRestore()
    }
  })

  it('loads a valid Bookmarks file', () => {
    const dir = tempDir()
    const file = path.join(dir, 'Bookmarks')
    fs.writeFileSync(
      file,
      JSON.stringify({
        roots: {
          bookmark_bar: { type: 'folder', name: 'Bar', children: [{ type: 'url', name: 'A', url: 'https://a.test/' }] }
        }
      }),
      'utf8'
    )
    const loaded = loadChromeBookmarks(file)
    expect(loaded.status).toBe('ready')
    if (loaded.status === 'ready') {
      expect(loaded.bookmarks.bookmarkBar).toEqual([{ kind: 'bookmark', title: 'A', url: 'https://a.test/' }])
      expect(loaded.bookmarks.other).toBeNull()
      expect(loaded.bookmarks.synced).toBeNull()
    }
  })
})
