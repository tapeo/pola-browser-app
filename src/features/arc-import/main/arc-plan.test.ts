import { describe, expect, it } from 'vitest'

import { buildArcImportPlan, type ArcImportContext } from './arc-plan'
import type { ArcFavorite, ArcNode, ArcSidebar, ArcSpace } from './arc-sidebar'

function tab(title: string, url: string): ArcNode {
  return { kind: 'tab', title, url }
}

function folder(title: string, children: ArcNode[]): ArcNode {
  return { kind: 'folder', title, children }
}

function space(overrides: Partial<ArcSpace> & { title: string }): ArcSpace {
  return {
    emoji: null,
    icon: null,
    profile: 'Default',
    pinned: [],
    invalidTabs: 0,
    ...overrides
  }
}

function sidebar(
  spaces: ArcSpace[],
  favorites: Map<string, ArcFavorite[]> = new Map(),
  favoritesInvalid: Map<string, number> = new Map()
): ArcSidebar {
  return { spaces, favoritesByProfile: favorites, favoritesInvalidByProfile: favoritesInvalid }
}

function context(overrides: Partial<ArcImportContext> = {}): ArcImportContext {
  return { spaceNames: [], essentialUrls: [], profileId: 'pr1', now: 1000, ...overrides }
}

describe('Arc import plan', () => {
  it('imports spaces with pinned tabs, folders and favorites as essentials', () => {
    const data = sidebar(
      [
        space({
          title: 'Work',
          emoji: '💼',
          pinned: [
            tab('Docs', 'https://docs.test/'),
            folder('Reading', [tab('Article', 'https://article.test/')]),
            tab('Mail', 'https://mail.test/')
          ]
        }),
        space({
          title: 'Empty',
          icon: 'bulb'
        })
      ],
      new Map([['Default', [{ title: 'Fav', url: 'https://fav.test/' }]]])
    )
    const plan = buildArcImportPlan(data, 'Default', context())
    expect(plan.counts).toEqual({ spaces: 2, folders: 1, tabs: 3, favorites: 1 })
    expect(plan.spaces).toEqual([
      { name: 'Work', emoji: '💼', defaultProfileId: 'pr1' },
      { name: 'Empty', emoji: '💡', defaultProfileId: 'pr1' }
    ])
    expect(plan.folders).toEqual([
      { name: 'Reading', collapsed: true, space: 0, parent: null, order: 1 }
    ])
    const docs = plan.tabs.find((item) => item.url === 'https://docs.test/')
    const mail = plan.tabs.find((item) => item.url === 'https://mail.test/')
    const article = plan.tabs.find((item) => item.url === 'https://article.test/')
    const fav = plan.tabs.find((item) => item.url === 'https://fav.test/')
    expect(docs).toMatchObject({
      kind: 'pinned',
      space: 0,
      folder: null,
      rootOrder: 0,
      profileId: 'pr1',
      pinnedUrl: 'https://docs.test/',
      lastActiveAt: 1000,
      favicon: '',
      active: false
    })
    expect(mail?.rootOrder).toBe(2)
    expect(article).toMatchObject({ kind: 'pinned', space: 0, folder: 0, rootOrder: null })
    expect(fav).toMatchObject({
      kind: 'essential',
      space: null,
      folder: null,
      rootOrder: null,
      profileId: 'pr1',
      pinnedUrl: 'https://fav.test/'
    })
  })

  it('names clashing spaces with (Arc) and (Arc 2)', () => {
    const data = sidebar([
      space({ title: 'Work' }),
      space({ title: 'Work' }),
      space({ title: 'Work' })
    ])
    const plan = buildArcImportPlan(data, 'Default', context({ spaceNames: ['Work'] }))
    expect(plan.spaces.map((item) => item.name)).toEqual(['Work (Arc)', 'Work (Arc 2)', 'Work (Arc 3)'])
    const again = buildArcImportPlan(data, 'Default', context({ spaceNames: ['Work', 'Work (Arc)'] }))
    expect(again.spaces.map((item) => item.name)).toEqual(['Work (Arc 2)', 'Work (Arc 3)', 'Work (Arc 4)'])
  })

  it('maps Arc icons and emoji to a single space emoji with a globe fallback', () => {
    const data = sidebar([
      space({ title: 'A', emoji: '🚀' }),
      space({ title: 'B', icon: 'pizza' }),
      space({ title: 'C', icon: 'unknown-icon' }),
      space({ title: 'D', emoji: '  ', icon: 'heart' })
    ])
    const plan = buildArcImportPlan(data, 'Default', context())
    expect(plan.spaces.map((item) => item.emoji)).toEqual(['🚀', '🍕', '🌐', '❤️'])
  })

  it('merges folders deeper than five levels into their depth-five ancestor', () => {
    const deepest = folder('L6', [tab('F', 'https://f.test/'), folder('L7', [tab('G', 'https://g.test/')])])
    const data = sidebar([
      space({
        title: 'Deep',
        pinned: [
          folder('L1', [
            tab('A', 'https://a.test/'),
            folder('L2', [
              tab('B', 'https://b.test/'),
              folder('L3', [
                tab('C', 'https://c.test/'),
                folder('L4', [
                  tab('D', 'https://d.test/'),
                  folder('L5', [tab('E', 'https://e.test/'), deepest])
                ])
              ])
            ])
          ])
        ]
      })
    ])
    const plan = buildArcImportPlan(data, 'Default', context())
    expect(plan.folders.map((item) => item.name)).toEqual(['L1', 'L2', 'L3', 'L4', 'L5'])
    expect(plan.folders.map((item) => item.parent)).toEqual([null, 0, 1, 2, 3])
    expect(plan.folders.map((item) => item.order)).toEqual([0, 0, 0, 0, 0])
    const placed = (url: string) => plan.tabs.find((item) => item.url === url)
    expect(placed('https://a.test/')?.folder).toBe(0)
    expect(placed('https://b.test/')?.folder).toBe(1)
    expect(placed('https://c.test/')?.folder).toBe(2)
    expect(placed('https://d.test/')?.folder).toBe(3)
    expect(placed('https://e.test/')?.folder).toBe(4)
    expect(placed('https://f.test/')?.folder).toBe(4)
    expect(placed('https://g.test/')?.folder).toBe(4)
    expect(plan.counts).toEqual({ spaces: 1, folders: 5, tabs: 7, favorites: 0 })
  })

  it('orders sibling folders and drops empty folders', () => {
    const data = sidebar([
      space({
        title: 'S',
        pinned: [
          tab('Root', 'https://root.test/'),
          folder('Empty', []),
          folder('First', [tab('A', 'https://a.test/')]),
          folder('Second', [folder('Nested B', [tab('B', 'https://b.test/')])]),
          folder('Third', [tab('C', 'https://c.test/')])
        ]
      })
    ])
    const plan = buildArcImportPlan(data, 'Default', context())
    expect(plan.folders.map((item) => item.name)).toEqual(['First', 'Second', 'Nested B', 'Third'])
    expect(plan.folders.map((item) => item.parent)).toEqual([null, null, 1, null])
    expect(plan.folders.map((item) => item.order)).toEqual([1, 2, 0, 3])
    const root = plan.tabs.find((item) => item.url === 'https://root.test/')
    expect(root?.rootOrder).toBe(0)
    expect(plan.tabs.find((item) => item.url === 'https://a.test/')?.folder).toBe(0)
    expect(plan.tabs.find((item) => item.url === 'https://a.test/')?.rootOrder).toBeNull()
  })

  it('skips duplicates per container and favorites already in Essentials', () => {
    const data = sidebar(
      [
        space({
          title: 'S',
          pinned: [
            tab('A', 'https://a.test/'),
            tab('A dup', 'https://a.test/'),
            folder('F', [tab('A in folder', 'https://a.test/'), tab('Dup in folder', 'https://d.test/'), tab('Dup again', 'https://d.test/')]),
            tab('D', 'https://d.test/')
          ]
        })
      ],
      new Map([
        [
          'Default',
          [
            { title: 'Existing', url: 'https://existing.test/' },
            { title: 'New', url: 'https://new.test/' },
            { title: 'New dup', url: 'https://new.test/' }
          ]
        ]
      ])
    )
    const plan = buildArcImportPlan(data, 'Default', context({ essentialUrls: ['https://existing.test/'] }))
    expect(plan.tabs.map((item) => item.url)).toEqual([
      'https://new.test/',
      'https://a.test/',
      'https://a.test/',
      'https://d.test/',
      'https://d.test/'
    ])
    expect(plan.counts).toEqual({ spaces: 1, folders: 1, tabs: 4, favorites: 1 })
    expect(plan.skipped).toBe(4)
  })

  it('counts invalid tabs from the selected profile spaces and favorites', () => {
    const data = sidebar(
      [space({ title: 'S', invalidTabs: 2 }), space({ title: 'Other', profile: 'Profile 1', invalidTabs: 5 })],
      new Map(),
      new Map([
        ['Default', 1],
        ['Profile 1', 9]
      ])
    )
    const plan = buildArcImportPlan(data, 'Default', context())
    expect(plan.skipped).toBe(3)
    expect(plan.spaces.map((item) => item.name)).toEqual(['S'])
  })

  it('keeps only the selected profile', () => {
    const data = sidebar(
      [
        space({ title: 'Personal', pinned: [tab('P', 'https://p.test/')] }),
        space({ title: 'Work', profile: 'Profile 1', pinned: [tab('W', 'https://w.test/')] })
      ],
      new Map([
        ['Default', [{ title: 'P fav', url: 'https://pfav.test/' }]],
        ['Profile 1', [{ title: 'W fav', url: 'https://wfav.test/' }]]
      ])
    )
    const plan = buildArcImportPlan(data, 'Profile 1', context())
    expect(plan.spaces.map((item) => item.name)).toEqual(['Work'])
    expect(plan.tabs.map((item) => item.url)).toEqual(['https://wfav.test/', 'https://w.test/'])
  })

  it('caps at 2000 tabs across favorites and pinned tabs and counts the rest as truncated', () => {
    const favorites: ArcFavorite[] = []
    for (let index = 0; index < 10; index += 1) {
      favorites.push({ title: `Fav ${index}`, url: `https://fav${index}.test/` })
    }
    const pinned: ArcNode[] = []
    for (let index = 0; index < 2000; index += 1) {
      pinned.push(tab(`Site ${index}`, `https://site${index}.test/`))
    }
    const data = sidebar([space({ title: 'Big', pinned })], new Map([['Default', favorites]]))
    const plan = buildArcImportPlan(data, 'Default', context())
    expect(plan.tabs).toHaveLength(2000)
    expect(plan.counts).toEqual({ spaces: 1, folders: 0, tabs: 1990, favorites: 10 })
    expect(plan.truncated).toBe(10)
    expect(plan.tabs[0].kind).toBe('essential')
    expect(plan.tabs[1999].url).toBe('https://site1989.test/')
  })
})
