import { describe, expect, it } from 'vitest'

import { buildZenImportPlan, type ImportContext } from './zen-plan'
import type { ZenFolder, ZenSession, ZenSpace, ZenTab } from './zen-session'

function space(uuid: string, name: string, icon: string): ZenSpace {
  return { uuid, name, icon }
}

function folder(
  id: string,
  name: string,
  workspaceId: string | null,
  parentId: string | null,
  collapsed: boolean
): ZenFolder {
  return { id, name, workspaceId, parentId, collapsed }
}

function tab(overrides: Partial<ZenTab>): ZenTab {
  const base: ZenTab = {
    entries: [{ url: 'https://example.com/', title: 'Example' }],
    index: 1,
    pinned: false,
    groupId: null,
    workspaceId: null,
    essential: false,
    empty: false,
    image: null,
    lastAccessed: 100
  }
  return { ...base, ...overrides }
}

function session(
  spaces: ZenSpace[],
  folders: ZenFolder[],
  tabs: ZenTab[],
  invalidTabs: number,
  invalidFolders: number
): ZenSession {
  return { spaces, folders, tabs, invalidTabs, invalidFolders }
}

function context(spaceNames: string[], essentialUrls: string[]): ImportContext {
  return { spaceNames, essentialUrls, profileId: 'pr1' }
}

describe('zen import plan', () => {
  it('creates spaces in order with mapped emoji and suffixes duplicate names', () => {
    const data = session(
      [
        space('{a}', 'Personal', 'chrome://browser/skin/zen-icons/selectable/flame.svg'),
        space('{b}', 'Work', '🇯🇵'),
        space('{c}', 'Other', 'chrome://browser/skin/zen-icons/selectable/unknown.svg'),
        space('{d}', 'Empty', '')
      ],
      [],
      [],
      0,
      0
    )
    const plan = buildZenImportPlan(data, context(['Personal'], []))
    expect(plan.spaces.map((item) => item.name)).toEqual(['Personal (Zen)', 'Work', 'Other', 'Empty'])
    expect(plan.spaces.map((item) => item.emoji)).toEqual(['🔥', '🇯🇵', '🌐', '🌐'])
    expect(plan.spaces.every((item) => item.defaultProfileId === 'pr1')).toBe(true)
    expect(plan.counts.spaces).toBe(4)
    expect(plan.tabs).toEqual([])
  })

  it('imports essentials globally and places other tabs by workspace and kind', () => {
    const data = session(
      [space('{a}', 'A', ''), space('{b}', 'B', '')],
      [],
      [
        tab({
          essential: true,
          workspaceId: null,
          lastAccessed: 10,
          image: 'data:image/png;base64,xyz',
          entries: [{ url: 'https://a.test/', title: 'A' }]
        }),
        tab({
          essential: true,
          workspaceId: '{a}',
          entries: [{ url: 'https://www.example.com/path', title: '  ' }]
        }),
        tab({ essential: true, entries: [{ url: 'https://a.test/', title: 'Again' }] }),
        tab({ essential: true, entries: [{ url: 'https://c.test/', title: 'Existing essential' }] }),
        tab({ pinned: true, workspaceId: '{a}', lastAccessed: 12, entries: [{ url: 'https://d.test/', title: 'D' }] }),
        tab({ pinned: false, workspaceId: '{b}', lastAccessed: 20, entries: [{ url: 'https://e.test/', title: 'E' }] }),
        tab({ pinned: true, workspaceId: '{zz}', lastAccessed: 5, entries: [{ url: 'https://f.test/', title: 'F' }] }),
        tab({ pinned: true, workspaceId: null, lastAccessed: 1, entries: [{ url: 'https://g.test/', title: 'G' }] })
      ],
      1,
      0
    )
    const plan = buildZenImportPlan(data, context(['Personal'], ['https://c.test/']))
    const essentials = plan.tabs.filter((item) => item.kind === 'essential')
    expect(essentials.map((item) => item.url)).toEqual(['https://a.test/', 'https://www.example.com/path'])
    expect(essentials.every((item) => item.space === null && item.folder === null)).toBe(true)
    expect(essentials.every((item) => item.pinnedUrl === item.url)).toBe(true)
    expect(essentials.every((item) => item.active === false)).toBe(true)
    expect(essentials[0].favicon).toBe('data:image/png;base64,xyz')
    expect(essentials[1].title).toBe('www.example.com')

    const d = plan.tabs.find((item) => item.url === 'https://d.test/')
    const e = plan.tabs.find((item) => item.url === 'https://e.test/')
    const f = plan.tabs.find((item) => item.url === 'https://f.test/')
    const g = plan.tabs.find((item) => item.url === 'https://g.test/')
    expect(d?.kind).toBe('pinned')
    expect(d?.space).toBe(0)
    expect(d?.pinnedUrl).toBe('https://d.test/')
    expect(d?.active).toBe(true)
    expect(e?.kind).toBe('regular')
    expect(e?.space).toBe(1)
    expect(e?.pinnedUrl).toBe('')
    expect(e?.active).toBe(true)
    expect(f?.space).toBe(0)
    expect(g?.space).toBe(0)
    expect(plan.tabs.filter((item) => item.active).length).toBe(2)
    expect(plan.counts).toEqual({ spaces: 2, folders: 0, tabs: 6 })
    expect(plan.skipped).toBe(3)
  })

  it('flattens nested folders, inherits spaces and drops empty folders', () => {
    const data = session(
      [space('{a}', 'A', ''), space('{b}', 'B', '')],
      [
        folder('f1', 'bookmarks', '{a}', null, true),
        folder('f2', 'games', null, 'f1', false),
        folder('f3', 'group', '{a}', null, false),
        folder('f4', 'stuff', '{a}', 'f3', false),
        folder('f5', 'Parent', '{b}', null, false),
        folder('f6', 'Child', null, 'f5', false),
        folder('f7', 'Orphan', null, null, false)
      ],
      [
        tab({ pinned: true, groupId: 'f1', workspaceId: '{a}', entries: [{ url: 'https://one.test/', title: 'One' }] }),
        tab({ pinned: true, groupId: 'f2', workspaceId: null, entries: [{ url: 'https://two.test/', title: 'Two' }] }),
        tab({ pinned: true, groupId: 'f4', workspaceId: '{a}', entries: [{ url: 'https://three.test/', title: 'Three' }] }),
        tab({ pinned: true, groupId: 'f6', workspaceId: null, entries: [{ url: 'https://four.test/', title: 'Four' }] }),
        tab({ pinned: true, groupId: 'f7', workspaceId: null, entries: [{ url: 'https://five.test/', title: 'Five' }] }),
        tab({ pinned: true, groupId: null, workspaceId: '{a}', entries: [{ url: 'https://six.test/', title: 'Six' }] })
      ],
      0,
      0
    )
    const plan = buildZenImportPlan(data, context(['Personal'], []))
    expect(plan.folders.map((item) => item.name)).toEqual([
      'bookmarks',
      'games',
      'group',
      'stuff',
      'Orphan',
      'Parent',
      'Child'
    ])
    expect(plan.folders.map((item) => item.space)).toEqual([0, 0, 0, 0, 0, 1, 1])
    expect(plan.folders.map((item) => item.parent)).toEqual([null, 0, null, 2, null, null, 5])

    expect(plan.folders[0].collapsed).toBe(true)
    const placed = (url: string) => plan.tabs.find((item) => item.url === url)
    expect(placed('https://one.test/')?.folder).toBe(0)
    expect(placed('https://one.test/')?.space).toBe(0)
    expect(placed('https://two.test/')?.folder).toBe(1)
    expect(placed('https://two.test/')?.space).toBe(0)
    expect(placed('https://three.test/')?.folder).toBe(3)
    expect(placed('https://four.test/')?.folder).toBe(6)
    expect(placed('https://four.test/')?.space).toBe(1)
    expect(placed('https://five.test/')?.folder).toBe(4)
    expect(placed('https://five.test/')?.space).toBe(0)
    expect(placed('https://six.test/')?.folder).toBeNull()
    expect(placed('https://six.test/')?.rootOrder).toBe(3)
    expect(placed('https://six.test/')?.space).toBe(0)
  })

  it('skips empty, duplicate and non-web tabs and clamps history index', () => {
    const data = session(
      [space('{a}', 'A', ''), space('{b}', 'B', '')],
      [folder('f1', 'Folder', '{a}', null, false)],
      [
        tab({ empty: true, entries: [{ url: 'https://x.test/', title: 'X' }] }),
        tab({ entries: [] }),
        tab({ entries: [{ url: 'chrome://settings', title: 'Settings' }] }),
        tab({ entries: [{ url: 'not a url', title: 'Bad' }] }),
        tab({ workspaceId: '{a}', entries: [{ url: 'https://dup.test/', title: 'Dup' }] }),
        tab({ workspaceId: '{a}', entries: [{ url: 'https://dup.test/', title: 'Dup again' }] }),
        tab({ pinned: true, workspaceId: '{a}', entries: [{ url: 'https://dup.test/', title: 'Dup pinned' }] }),
        tab({ pinned: true, groupId: 'f1', entries: [{ url: 'https://dup.test/', title: 'Dup folder' }] }),
        tab({ workspaceId: '{b}', entries: [{ url: 'https://dup.test/', title: 'Dup B' }] }),
        tab({
          workspaceId: '{a}',
          index: 5,
          entries: [
            { url: 'https://old.test/', title: 'Old' },
            { url: 'https://new.test/p', title: 'New' }
          ]
        })
      ],
      2,
      0
    )
    const plan = buildZenImportPlan(data, context(['Personal'], []))
    expect(plan.counts).toEqual({ spaces: 2, folders: 1, tabs: 4 })
    expect(plan.skipped).toBe(8)
    const urls = plan.tabs.map((item) => item.url)
    expect(urls).toEqual(['https://dup.test/', 'https://dup.test/', 'https://dup.test/', 'https://new.test/p'])
    const folderTab = plan.tabs[1]
    const spaceBTab = plan.tabs[2]
    const clamped = plan.tabs[3]
    expect(folderTab.folder).toBe(0)
    expect(folderTab.kind).toBe('pinned')
    expect(spaceBTab.space).toBe(1)
    expect(clamped.title).toBe('New')
    expect(clamped.kind).toBe('regular')
    expect(clamped.folder).toBeNull()
    expect(clamped.space).toBe(0)
  })

  it('keeps only small data image favicons and falls back to the hostname for empty titles', () => {
    const big = `data:image/png;base64,${'a'.repeat(70000)}`
    const data = session(
      [space('{a}', 'A', '')],
      [],
      [
        tab({
          workspaceId: '{a}',
          entries: [{ url: 'https://www.example.com/x', title: '   ' }],
          image: big
        }),
        tab({
          workspaceId: '{a}',
          entries: [{ url: 'https://two.test/', title: 'Two' }],
          image: 'https://two.test/favicon.ico'
        }),
        tab({
          workspaceId: '{a}',
          entries: [{ url: 'https://three.test/', title: 'Three' }],
          image: 'data:image/png;base64,abc'
        }),
        tab({ workspaceId: '{a}', entries: [{ url: 'https://four.test/' }], image: 'data:text/plain;base64,abc' })
      ],
      0,
      0
    )
    const plan = buildZenImportPlan(data, context(['Personal'], []))
    expect(plan.tabs[0].title).toBe('www.example.com')
    expect(plan.tabs[0].favicon).toBe('')
    expect(plan.tabs[1].favicon).toBe('')
    expect(plan.tabs[2].favicon).toBe('data:image/png;base64,abc')
    expect(plan.tabs[3].favicon).toBe('')
    expect(plan.tabs[3].title).toBe('four.test')
  })

  it('returns an empty plan when the session has no spaces', () => {
    const data = session([], [], [tab({})], 0, 0)
    const plan = buildZenImportPlan(data, context(['Personal'], []))
    expect(plan.counts).toEqual({ spaces: 0, folders: 0, tabs: 0 })
    expect(plan.spaces).toEqual([])
  })
})
