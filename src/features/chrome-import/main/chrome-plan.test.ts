import { describe, expect, it } from 'vitest'

import type { ChromeBookmarks, ChromeNode } from './chrome-bookmarks'
import { emptyChromeFavicons } from './chrome-icons'
import { buildChromeImportPlan, type ChromeImportContext } from './chrome-plan'

function bookmark(title: string, url: string): ChromeNode {
  return { kind: 'bookmark', title, url }
}

function folder(title: string, children: ChromeNode[]): ChromeNode {
  return { kind: 'folder', title, children }
}

function bookmarks(overrides: Partial<ChromeBookmarks>): ChromeBookmarks {
  return { bookmarkBar: [], other: null, synced: null, ...overrides }
}

function context(overrides: Partial<ChromeImportContext> = {}): ChromeImportContext {
  return {
    spaceNames: [],
    profileId: 'pr1',
    now: 1000,
    profileName: 'Default',
    hasMultipleProfiles: false,
    ...overrides
  }
}

describe('Chrome import plan', () => {
  it('maps the bookmarks bar at the root and other roots as collapsed folders', () => {
    const data = bookmarks({
      bookmarkBar: [bookmark('Bar', 'https://bar.test/'), folder('Reading', [bookmark('Article', 'https://article.test/')])],
      other: { title: 'Other Bookmarks', children: [bookmark('Other', 'https://other.test/')] },
      synced: { title: '', children: [bookmark('Mobile', 'https://mobile.test/')] }
    })
    const plan = buildChromeImportPlan(data, context())
    expect(plan.spaceName).toBe('Chrome')
    expect(plan.spaces).toEqual([{ name: 'Chrome', emoji: '🌐', defaultProfileId: 'pr1' }])
    expect(plan.tabs.map((tab) => tab.url)).toEqual([
      'https://bar.test/',
      'https://article.test/',
      'https://other.test/',
      'https://mobile.test/'
    ])
    expect(plan.folders.map((item) => item.name)).toEqual(['Reading', 'Other Bookmarks', 'Mobile Bookmarks'])
    expect(plan.folders.map((item) => item.parent)).toEqual([null, null, null])
    expect(plan.folders.map((item) => item.order)).toEqual([1, 2, 3])
    expect(plan.folders.every((item) => item.collapsed)).toBe(true)
    const byUrl = (url: string) => plan.tabs.find((tab) => tab.url === url)
    expect(byUrl('https://bar.test/')?.rootOrder).toBe(0)
    expect(byUrl('https://bar.test/')?.folder).toBeNull()
    expect(byUrl('https://article.test/')?.folder).toBe(0)
    expect(byUrl('https://article.test/')?.rootOrder).toBeNull()
    expect(byUrl('https://other.test/')?.folder).toBe(1)
    expect(byUrl('https://mobile.test/')?.folder).toBe(2)
    expect(plan.counts).toEqual({ bookmarks: 4, folders: 3 })
    expect(plan.skipped).toBe(0)
    expect(plan.truncated).toBe(0)
    expect(plan.tabs.every((tab) => tab.kind === 'pinned')).toBe(true)
    expect(plan.tabs.every((tab) => tab.profileId === 'pr1')).toBe(true)
    expect(plan.tabs.every((tab) => tab.lastActiveAt === 1000)).toBe(true)
    expect(plan.tabs.every((tab) => tab.pinnedUrl === tab.url)).toBe(true)
    expect(plan.tabs.every((tab) => tab.active === false)).toBe(true)
    expect(plan.tabs.every((tab) => tab.favicon === '')).toBe(true)
  })

  it('attaches Chrome favicons by exact URL, then by origin', () => {
    const favicons = emptyChromeFavicons()
    favicons.byUrl.set('https://f.test/page', 'data:image/png;base64,exact')
    favicons.byOrigin.set('https://g.test', 'data:image/png;base64,origin')
    const data = bookmarks({
      bookmarkBar: [bookmark('F', 'https://f.test/page'), bookmark('G', 'https://g.test/article')]
    })
    const plan = buildChromeImportPlan(data, { ...context(), favicons })
    expect(plan.tabs.find((tab) => tab.url === 'https://f.test/page')?.favicon).toBe(
      'data:image/png;base64,exact'
    )
    expect(plan.tabs.find((tab) => tab.url === 'https://g.test/article')?.favicon).toBe(
      'data:image/png;base64,origin'
    )
  })

  it('merges folders deeper than five levels into their depth-five ancestor', () => {
    const deepest = folder('L6', [bookmark('F', 'https://f.test/'), folder('L7', [bookmark('G', 'https://g.test/')])])
    const data = bookmarks({
      bookmarkBar: [
        folder('L1', [
          bookmark('A', 'https://a.test/'),
          folder('L2', [
            bookmark('B', 'https://b.test/'),
            folder('L3', [
              bookmark('C', 'https://c.test/'),
              folder('L4', [
                bookmark('D', 'https://d.test/'),
                folder('L5', [bookmark('E', 'https://e.test/'), deepest])
              ])
            ])
          ])
        ])
      ]
    })
    const plan = buildChromeImportPlan(data, context())
    expect(plan.folders.map((item) => item.name)).toEqual(['L1', 'L2', 'L3', 'L4', 'L5'])
    expect(plan.folders.map((item) => item.parent)).toEqual([null, 0, 1, 2, 3])
    const placed = (url: string) => plan.tabs.find((item) => item.url === url)
    expect(placed('https://a.test/')?.folder).toBe(0)
    expect(placed('https://e.test/')?.folder).toBe(4)
    expect(placed('https://f.test/')?.folder).toBe(4)
    expect(placed('https://g.test/')?.folder).toBe(4)
    expect(plan.counts).toEqual({ bookmarks: 7, folders: 5 })
  })

  it('drops empty folders, skips duplicates and non-web URLs per container', () => {
    const data = bookmarks({
      bookmarkBar: [
        bookmark('Root', 'https://root.test/'),
        bookmark('Root dup', 'https://root.test/'),
        bookmark('Chrome page', 'chrome://settings'),
        folder('Empty', []),
        folder('First', [
          bookmark('A', 'https://a.test/'),
          bookmark('A dup', 'https://a.test/'),
          bookmark('Dup elsewhere', 'https://root.test/')
        ]),
        folder('Second', [folder('Nested', [bookmark('B', 'https://b.test/')])]),
        folder('Third', [bookmark('C', 'https://c.test/')])
      ]
    })
    const plan = buildChromeImportPlan(data, context())
    expect(plan.folders.map((item) => item.name)).toEqual(['First', 'Second', 'Nested', 'Third'])
    expect(plan.folders.map((item) => item.parent)).toEqual([null, null, 1, null])
    expect(plan.tabs.map((item) => item.url)).toEqual([
      'https://root.test/',
      'https://a.test/',
      'https://root.test/',
      'https://b.test/',
      'https://c.test/'
    ])
    expect(plan.skipped).toBe(3)
    expect(plan.counts).toEqual({ bookmarks: 5, folders: 4 })
  })

  it('names the space after the profile when Chrome has several profiles', () => {
    const data = bookmarks({ bookmarkBar: [bookmark('A', 'https://a.test/')] })
    const single = buildChromeImportPlan(data, context())
    expect(single.spaceName).toBe('Chrome')
    const clash = buildChromeImportPlan(data, context({ spaceNames: ['Chrome'] }))
    expect(clash.spaceName).toBe('Chrome 2')
    const multi = buildChromeImportPlan(data, context({ profileName: 'Work', hasMultipleProfiles: true }))
    expect(multi.spaceName).toBe('Chrome (Work)')
    const multiClash = buildChromeImportPlan(
      data,
      context({ profileName: 'Work', hasMultipleProfiles: true, spaceNames: ['Chrome (Work)', 'Chrome (Work) 2'] })
    )
    expect(multiClash.spaceName).toBe('Chrome (Work) 3')
    const namedChrome = buildChromeImportPlan(
      data,
      context({ profileName: 'chrome', hasMultipleProfiles: true })
    )
    expect(namedChrome.spaceName).toBe('Chrome')
  })

  it('caps at 2000 bookmarks and counts the rest as truncated', () => {
    const nodes: ChromeNode[] = []
    for (let index = 0; index < 2010; index += 1) {
      nodes.push(bookmark(`Site ${index}`, `https://site${index}.test/`))
    }
    const plan = buildChromeImportPlan(bookmarks({ bookmarkBar: nodes }), context())
    expect(plan.tabs).toHaveLength(2000)
    expect(plan.counts).toEqual({ bookmarks: 2000, folders: 0 })
    expect(plan.truncated).toBe(10)
    expect(plan.tabs[1999].url).toBe('https://site1999.test/')
  })

  it('falls back to the hostname for untitled bookmarks and to Folder for untitled folders', () => {
    const data = bookmarks({
      bookmarkBar: [bookmark('   ', 'https://host.test/path'), folder('   ', [bookmark('B', 'https://b.test/')])]
    })
    const plan = buildChromeImportPlan(data, context())
    expect(plan.tabs.find((tab) => tab.url === 'https://host.test/path')?.title).toBe('host.test')
    expect(plan.folders.map((item) => item.name)).toEqual(['Folder'])
  })
})
