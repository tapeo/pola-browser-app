import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import {
  SafariBookmarksError,
  classifyReadError,
  loadSafariBookmarks,
  readSafariBookmarks
} from './safari-bookmarks'

const BOOKMARKS_B64 =
  'YnBsaXN0MDDTAQIDBDg5WENoaWxkcmVuVVRpdGxlXxAWV2ViQm9va21hcmtGaWxlVmVyc2lvbqYFGSMqMTTTAQIGBxgXXxAPV2ViQm9va21hcmtUeXBloggQ0wkKBgsOD11VUklEaWN0aW9uYXJ5WVVSTFN0cmluZ9EMDVV0aXRsZVdFeGFtcGxlXxAUaHR0cHM6Ly9leGFtcGxlLmNvbS9fEBNXZWJCb29rbWFya1R5cGVMZWFm0wECBhEWF6ES0wkKBhMVD9EMFFlOZXdzIFNpdGVfEBVodHRwczovL25ld3MuZXhhbXBsZS9UTmV3c18QE1dlYkJvb2ttYXJrVHlwZUxpc3RcQm9va21hcmtzQmFy0wECBhoiF6IbHtMCCgYcHQ9cTm8gVVJJIFRpdGxlXxAXaHR0cHM6Ly9uby11cmkuZXhhbXBsZS/TCQoGHyEP0QwgW0Jvb2ttYXJrbGV0XxATamF2YXNjcmlwdDphbGVydCgxKV1Cb29rbWFya3NNZW510wECBiQpF6El0wkKBiYoD9EMJ1REb2NzXxAVaHR0cHM6Ly9kb2NzLmV4YW1wbGUvVFdvcmvTAQIGKzAXoSzTCQoGLS8P0QwuWlJlYWQgTGF0ZXJfEBVodHRwczovL3JlYWQuZXhhbXBsZS9fEBVjb20uYXBwbGUuUmVhZGluZ0xpc3TSAgYyM1dIaXN0b3J5XxAUV2ViQm9va21hcmtUeXBlUHJveHnTCQoGNTcP0Qw2WVJvb3QgTGVhZl8QFWh0dHBzOi8vcm9vdC5leGFtcGxlL1lCb29rbWFya3MQAQAIAA8AGAAeADcAPgBFAFcAWgBhAG8AeQB8AIIAigChALcAvgDAAMcAygDUAOwA8QEHARQBGwEeASUBMgFMAVMBVgFiAXgBhgGNAY8BlgGZAZ4BtgG7AcIBxAHLAc4B2QHxAgkCDgIWAi0CNAI3AkECWQJjAAAAAAAAAgEAAAAAAAAAOgAAAAAAAAAAAAAAAAAAAmU='

describe('Safari bookmark reader', () => {
  it('reads favorites, the bookmarks menu and user folders and skips Apple lists and proxies', () => {
    const bookmarks = readSafariBookmarks(Buffer.from(BOOKMARKS_B64, 'base64'))
    expect(bookmarks.favorites).toEqual([
      { kind: 'bookmark', title: 'Example', url: 'https://example.com/' },
      {
        kind: 'folder',
        title: 'News',
        children: [{ kind: 'bookmark', title: 'News Site', url: 'https://news.example/' }]
      }
    ])
    expect(bookmarks.menu).toEqual([
      { kind: 'bookmark', title: 'No URI Title', url: 'https://no-uri.example/' },
      { kind: 'bookmark', title: 'Bookmarklet', url: 'javascript:alert(1)' }
    ])
    expect(bookmarks.others).toEqual([
      {
        kind: 'folder',
        title: 'Work',
        children: [{ kind: 'bookmark', title: 'Docs', url: 'https://docs.example/' }]
      },
      { kind: 'bookmark', title: 'Root Leaf', url: 'https://root.example/' }
    ])
  })

  it('rejects buffers that are not a binary plist with a Children array', () => {
    expect(() => readSafariBookmarks(Buffer.from('not a plist'))).toThrow(SafariBookmarksError)
    const noChildren = Buffer.from(
      'YnBsaXN0MDDRAQJVVGl0bGVbTm8gQ2hpbGRyZW4ICxEAAAAAAAABAQAAAAAAAAADAAAAAAAAAAAAAAAAAAAAHQ==',
      'base64'
    )
    expect(() => readSafariBookmarks(noChildren)).toThrow(SafariBookmarksError)
  })

  it('classifies read errors by code', () => {
    expect(classifyReadError({ code: 'ENOENT' })).toBe('missing')
    expect(classifyReadError({ code: 'ENOTDIR' })).toBe('missing')
    expect(classifyReadError({ code: 'EPERM' })).toBe('denied')
    expect(classifyReadError({ code: 'EACCES' })).toBe('denied')
    expect(classifyReadError({ code: 'EIO' })).toBe('failed')
    expect(classifyReadError(new Error('boom'))).toBe('failed')
    expect(classifyReadError(null)).toBe('failed')
  })

  it('loads a bookmarks file from disk and reports a missing file', async () => {
    const dir = await fs.promises.mkdtemp(path.join(os.tmpdir(), 'pola-safari-'))
    try {
      const missing = path.join(dir, 'Bookmarks.plist')
      expect(await loadSafariBookmarks(missing)).toEqual({ status: 'missing' })
      await fs.promises.writeFile(missing, Buffer.from(BOOKMARKS_B64, 'base64'))
      const loaded = await loadSafariBookmarks(missing)
      expect(loaded.status).toBe('ready')
      if (loaded.status === 'ready') {
        expect(loaded.bookmarks.favorites).toHaveLength(2)
      }
    } finally {
      await fs.promises.rm(dir, { recursive: true, force: true })
    }
  })
})
