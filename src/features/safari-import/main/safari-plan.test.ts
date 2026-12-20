import { describe, expect, it } from 'vitest'

import { buildSafariImportPlan, type SafariImportContext } from './safari-plan'
import type { SafariBookmarks, SafariNode } from './safari-bookmarks'
import { emptySafariFavicons } from './safari-icons'

function bookmark(title: string, url: string): SafariNode {
  return { kind: 'bookmark', title, url }
}

function folder(title: string, children: SafariNode[]): SafariNode {
  return { kind: 'folder', title, children }
}

function bookmarks(overrides: Partial<SafariBookmarks>): SafariBookmarks {
  return { favorites: [], menu: [], others: [], ...overrides }
}

function context(spaceNames: string[] = [], now = 1000): SafariImportContext {
  return { spaceNames, profileId: 'pr1', now }
}

describe('Safari import plan', () => {
  it('orders root items, folders and menu items in plist order', () => {
    const data = bookmarks({
      favorites: [
        bookmark('F', 'https://f.test/'),
        folder('Fav Folder', [bookmark('FF', 'https://ff.test/')])
      ],
      menu: [bookmark('M', 'https://m.test/')],
      others: [bookmark('O', 'https://o.test/'), folder('Work', [bookmark('W', 'https://w.test/')])]
    })
    const plan = buildSafariImportPlan(data, context())
    expect(plan.spaceName).toBe('Safari')
    expect(plan.spaces).toEqual([{ name: 'Safari', emoji: '🧭', defaultProfileId: 'pr1' }])
    expect(plan.tabs.map((tab) => tab.url)).toEqual([
      'https://f.test/',
      'https://ff.test/',
      'https://m.test/',
      'https://o.test/',
      'https://w.test/'
    ])
    expect(plan.folders.map((item) => item.name)).toEqual(['Fav Folder', 'Bookmarks Menu', 'Work'])
    expect(plan.folders.map((item) => item.parent)).toEqual([null, null, null])
    expect(plan.folders.map((item) => item.order)).toEqual([1, 2, 4])
    expect(plan.folders.every((item) => item.collapsed)).toBe(true)
    expect(plan.folders.every((item) => item.space === 0)).toBe(true)
    const byUrl = (url: string) => plan.tabs.find((tab) => tab.url === url)
    expect(byUrl('https://f.test/')?.folder).toBeNull()
    expect(byUrl('https://f.test/')?.rootOrder).toBe(0)
    expect(byUrl('https://ff.test/')?.folder).toBe(0)
    expect(byUrl('https://ff.test/')?.rootOrder).toBeNull()
    expect(byUrl('https://m.test/')?.folder).toBe(1)
    expect(byUrl('https://o.test/')?.folder).toBeNull()
    expect(byUrl('https://o.test/')?.rootOrder).toBe(3)
    expect(byUrl('https://w.test/')?.folder).toBe(2)
    expect(plan.counts).toEqual({ bookmarks: 5, folders: 3 })
    expect(plan.skipped).toBe(0)
    expect(plan.truncated).toBe(0)
    expect(plan.tabs.every((tab) => tab.kind === 'pinned')).toBe(true)
    expect(plan.tabs.every((tab) => tab.profileId === 'pr1')).toBe(true)
    expect(plan.tabs.every((tab) => tab.lastActiveAt === 1000)).toBe(true)
    expect(plan.tabs.every((tab) => tab.pinnedUrl === tab.url)).toBe(true)
    expect(plan.tabs.every((tab) => tab.favicon === '')).toBe(true)
    expect(plan.tabs.every((tab) => tab.active === false)).toBe(true)
  })

  it('attaches Safari favicons by exact URL, then by origin', () => {
    const favicons = emptySafariFavicons()
    favicons.byUrl.set('https://f.test/page', 'data:image/png;base64,exact')
    favicons.byOrigin.set('https://g.test', 'data:image/png;base64,origin')
    const data = bookmarks({
      favorites: [bookmark('F', 'https://f.test/page'), bookmark('G', 'https://g.test/article')]
    })
    const plan = buildSafariImportPlan(data, { ...context(), favicons })
    expect(plan.tabs.find((tab) => tab.url === 'https://f.test/page')?.favicon).toBe(
      'data:image/png;base64,exact'
    )
    expect(plan.tabs.find((tab) => tab.url === 'https://g.test/article')?.favicon).toBe(
      'data:image/png;base64,origin'
    )
  })

  it('merges bookmarks deeper than five folders into their depth-five ancestor', () => {
    const deepest = folder('L6', [
      bookmark('F', 'https://f.test/'),
      folder('L7', [bookmark('G', 'https://g.test/')])
    ])
    const data = bookmarks({
      favorites: [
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
    const plan = buildSafariImportPlan(data, context())
    expect(plan.folders.map((item) => item.name)).toEqual(['L1', 'L2', 'L3', 'L4', 'L5'])
    expect(plan.folders.map((item) => item.parent)).toEqual([null, 0, 1, 2, 3])
    const placed = (url: string) => plan.tabs.find((tab) => tab.url === url)
    expect(placed('https://a.test/')?.folder).toBe(0)
    expect(placed('https://b.test/')?.folder).toBe(1)
    expect(placed('https://c.test/')?.folder).toBe(2)
    expect(placed('https://d.test/')?.folder).toBe(3)
    expect(placed('https://e.test/')?.folder).toBe(4)
    expect(placed('https://f.test/')?.folder).toBe(4)
    expect(placed('https://g.test/')?.folder).toBe(4)
    expect(plan.counts).toEqual({ bookmarks: 7, folders: 5 })
  })

  it('drops empty folders and skips invalid, duplicate and non-web bookmarks', () => {
    const data = bookmarks({
      favorites: [
        folder('Empty', []),
        folder('Invalid only', [bookmark('Bad', 'javascript:alert(1)')]),
        bookmark('A', 'https://a.com'),
        bookmark('A again', 'https://a.test/other'),
        bookmark('A dup', 'https://a.com/'),
        folder('Nested', [bookmark('A in folder', 'https://a.com/')]),
        bookmark('FTP', 'ftp://files.test/'),
        bookmark('Empty URL', '   '),
        bookmark('Broken URL', 'not a url')
      ]
    })
    const plan = buildSafariImportPlan(data, context())
    expect(plan.folders.map((item) => item.name)).toEqual(['Nested'])
    expect(plan.tabs.map((tab) => tab.url)).toEqual(['https://a.com/', 'https://a.test/other', 'https://a.com/'])
    expect(plan.tabs[0].title).toBe('A')
    expect(plan.tabs[2].folder).toBe(0)
    expect(plan.skipped).toBe(5)
  })

  it('uses the hostname when the title is empty and normalizes the URL', () => {
    const plan = buildSafariImportPlan(
      bookmarks({ favorites: [bookmark('  ', ' https://www.Example.com ')] }),
      context()
    )
    expect(plan.tabs).toHaveLength(1)
    expect(plan.tabs[0].url).toBe('https://www.example.com/')
    expect(plan.tabs[0].title).toBe('www.example.com')
  })

  it('names the space Safari, Safari 2, Safari 3 on name clashes and falls back for empty folder titles', () => {
    const data = bookmarks({ favorites: [folder('   ', [bookmark('A', 'https://a.test/')])] })
    const first = buildSafariImportPlan(data, context(['Safari']))
    expect(first.spaceName).toBe('Safari 2')
    expect(first.folders[0].name).toBe('Folder')
    const second = buildSafariImportPlan(data, context(['Safari', 'Safari 2']))
    expect(second.spaceName).toBe('Safari 3')
  })

  it('caps the import at 2000 bookmarks and counts the rest as truncated', () => {
    const items: SafariNode[] = []
    for (let index = 0; index < 2003; index += 1) {
      items.push(bookmark(`Site ${index}`, `https://site${index}.test/`))
    }
    const plan = buildSafariImportPlan(bookmarks({ favorites: items }), context())
    expect(plan.tabs).toHaveLength(2000)
    expect(plan.counts).toEqual({ bookmarks: 2000, folders: 0 })
    expect(plan.skipped).toBe(0)
    expect(plan.truncated).toBe(3)
    expect(plan.tabs[1999].url).toBe('https://site1999.test/')
  })
})
