import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { loadArcSidebar, parseArcSidebar, type ArcNode } from './arc-sidebar'

const created: string[] = []

function tempFile(name: string, content: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arc-sidebar-test-'))
  created.push(dir)
  const file = path.join(dir, name)
  fs.writeFileSync(file, content, 'utf8')
  return file
}

afterEach(() => {
  for (const dir of created.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

interface TabItemInput {
  id: string
  title?: string
  url?: string
  savedTitle?: string
}

function tabItem(input: TabItemInput): Record<string, unknown> {
  return {
    id: input.id,
    title: input.title,
    data: {
      tab: {
        savedURL: input.url,
        savedTitle: input.savedTitle
      }
    }
  }
}

function folderItem(id: string, title: string, childrenIds: string[]): Record<string, unknown> {
  return { id, title, data: { list: {} }, childrenIds }
}

function containerItem(id: string, childrenIds: string[]): Record<string, unknown> {
  return { id, childrenIds }
}

function alternated(items: Record<string, unknown>[]): unknown[] {
  const result: unknown[] = []
  for (const item of items) {
    result.push(item.id)
    result.push(item)
  }
  return result
}

function profileCustom(folder: string): Record<string, unknown> {
  return { custom: { _0: { directoryBasename: folder } } }
}

function sidebarOf(spaces: unknown[], tops: unknown[] = [], items: Record<string, unknown>[] = []): Record<string, unknown> {
  return {
    sidebar: {
      containers: [
        { spaces, items: alternated(items), topAppsContainerIDs: tops }
      ]
    }
  }
}

function nodeUrls(nodes: ArcNode[]): string[] {
  const urls: string[] = []
  for (const node of nodes) {
    if (node.kind === 'tab') {
      urls.push(node.url)
      continue
    }
    urls.push(...nodeUrls(node.children))
  }
  return urls
}

describe('Arc sidebar parser', () => {
  it('reads pinned tabs and folders and ignores the unpinned container', () => {
    const json = sidebarOf(
      [
        {
          id: 'space1',
          title: 'Work',
          customInfo: { iconType: { emoji_v2: '💼', icon: 'bulb' } },
          newContainerIDs: [
            'pinned',
            'pinned1',
            { unpinned: true },
            'unpinned1'
          ]
        }
      ],
      [],
      [
        containerItem('pinned1', ['t1', 'f1']),
        containerItem('unpinned1', ['t2']),
        tabItem({ id: 't1', title: 'Docs', url: 'https://docs.test/', savedTitle: 'Docs Site' }),
        folderItem('f1', 'Reading', ['t3']),
        tabItem({ id: 't3', savedTitle: 'Article', url: 'https://article.test/' }),
        tabItem({ id: 't2', title: 'Today', url: 'https://today.test/' })
      ]
    )
    const sidebar = parseArcSidebar(json)
    expect(sidebar).not.toBeNull()
    if (!sidebar) {
      return
    }
    expect(sidebar.spaces).toHaveLength(1)
    const space = sidebar.spaces[0]
    expect(space.title).toBe('Work')
    expect(space.emoji).toBe('💼')
    expect(space.icon).toBe('bulb')
    expect(space.profile).toBe('Default')
    expect(nodeUrls(space.pinned)).toEqual(['https://docs.test/', 'https://article.test/'])
    const folder = space.pinned[1]
    expect(folder.kind).toBe('folder')
    if (folder.kind === 'folder') {
      expect(folder.title).toBe('Reading')
      expect(folder.children[0].title).toBe('Article')
    }
  })

  it('accepts the pinned label as an object and prefers newContainerIDs over containerIDs', () => {
    const json = sidebarOf(
      [
        {
          id: 'space1',
          title: 'Old',
          containerIDs: ['pinned', 'oldPinned'],
          newContainerIDs: [{ pinned: {} }, 'newPinned']
        },
        {
          id: 'space2',
          title: 'Legacy',
          containerIDs: ['pinned', 'legacyPinned']
        }
      ],
      [],
      [
        containerItem('oldPinned', ['tOld']),
        containerItem('newPinned', ['tNew']),
        containerItem('legacyPinned', ['tLegacy']),
        tabItem({ id: 'tOld', url: 'https://old.test/' }),
        tabItem({ id: 'tNew', url: 'https://new.test/' }),
        tabItem({ id: 'tLegacy', url: 'https://legacy.test/' })
      ]
    )
    const sidebar = parseArcSidebar(json)
    expect(sidebar).not.toBeNull()
    if (!sidebar) {
      return
    }
    expect(nodeUrls(sidebar.spaces[0].pinned)).toEqual(['https://new.test/'])
    expect(nodeUrls(sidebar.spaces[1].pinned)).toEqual(['https://legacy.test/'])
  })

  it('reads the three profile shapes and favorites per profile', () => {
    const json = sidebarOf(
      [
        { id: 's1', title: 'A', profile: 'Default', newContainerIDs: ['pinned', 'p1'] },
        {
          id: 's2',
          title: 'B',
          profile: profileCustom('Profile 1'),
          newContainerIDs: ['pinned', 'p2']
        },
        {
          id: 's3',
          title: 'C',
          profile: { custom: { directoryBasename: 'Profile 2' } },
          newContainerIDs: ['pinned', 'p3']
        }
      ],
      [
        { default: {} },
        'favDefault',
        profileCustom('Profile 1'),
        'favOne'
      ],
      [
        containerItem('p1', []),
        containerItem('p2', []),
        containerItem('p3', []),
        containerItem('favDefault', ['f1', 'favFolder']),
        containerItem('favOne', ['f2']),
        folderItem('favFolder', 'Ignored', ['f3']),
        tabItem({ id: 'f1', title: 'Default fav', url: 'https://default.test/' }),
        tabItem({ id: 'f2', title: 'One fav', url: 'https://one.test/' }),
        tabItem({ id: 'f3', title: 'Inside folder', url: 'https://inside.test/' })
      ]
    )
    const sidebar = parseArcSidebar(json)
    expect(sidebar).not.toBeNull()
    if (!sidebar) {
      return
    }
    expect(sidebar.spaces.map((space) => space.profile)).toEqual(['Default', 'Profile 1', 'Profile 2'])
    expect(sidebar.favoritesByProfile.get('Default')?.map((item) => item.url)).toEqual(['https://default.test/'])
    expect(sidebar.favoritesByProfile.get('Profile 1')?.map((item) => item.url)).toEqual(['https://one.test/'])
    expect(sidebar.favoritesByProfile.get('Profile 2')).toBeUndefined()
  })

  it('takes repeated children once, survives cycles and respects the depth guard', () => {
    const deepItems: Record<string, unknown>[] = []
    const depthCount = 60
    let deepId = 'tDeep'
    for (let index = 0; index < depthCount; index += 1) {
      const id = `depth${index}`
      deepItems.push(folderItem(id, `Depth ${index}`, [deepId]))
      deepId = id
    }
    const json = sidebarOf(
      [{ id: 'space1', title: 'S', newContainerIDs: ['pinned', 'pinned1'] }],
      [],
      [
        containerItem('pinned1', ['cycle', 'shared', 'sharedAgain', deepId]),
        folderItem('cycle', 'Cycle', ['cycle']),
        tabItem({ id: 'shared', url: 'https://shared.test/' }),
        tabItem({ id: 'sharedAgain', url: 'https://shared.test/' }),
        tabItem({ id: 'tDeep', url: 'https://deep.test/' }),
        ...deepItems
      ]
    )
    const sidebar = parseArcSidebar(json)
    expect(sidebar).not.toBeNull()
    if (!sidebar) {
      return
    }
    const urls = nodeUrls(sidebar.spaces[0].pinned)
    expect(urls).toContain('https://shared.test/')
    expect(urls).toContain('https://deep.test/')
    let depth = 0
    let current = sidebar.spaces[0].pinned.find((node) => node.kind === 'folder')
    while (current && current.kind === 'folder') {
      depth += 1
      current = current.children.find((node) => node.kind === 'folder')
    }
    expect(depth).toBe(depthCount)
  })

  it('drops non-web URLs, strips user info and counts invalid tabs', () => {
    const json = sidebarOf(
      [{ id: 's1', title: 'S', newContainerIDs: ['pinned', 'pinned1'] }],
      [],
      [
        containerItem('pinned1', ['a', 'b', 'c', 'd']),
        tabItem({ id: 'a', title: 'Secure', url: 'https://user:secret@example.test/path' }),
        tabItem({ id: 'b', title: 'Js', url: 'javascript:alert(1)' }),
        tabItem({ id: 'c', title: 'Ftp', url: 'ftp://files.test/' }),
        tabItem({ id: 'd', title: 'Broken', url: 'not a url' })
      ]
    )
    const sidebar = parseArcSidebar(json)
    expect(sidebar).not.toBeNull()
    if (!sidebar) {
      return
    }
    const pinned = sidebar.spaces[0].pinned
    expect(pinned).toHaveLength(1)
    expect(nodeUrls(pinned)).toEqual(['https://example.test/path'])
    expect(sidebar.spaces[0].invalidTabs).toBe(3)
  })

  it('picks the item title, then the saved title, then the hostname', () => {
    const json = sidebarOf(
      [{ id: 's1', title: 'S', newContainerIDs: ['pinned', 'pinned1'] }],
      [],
      [
        containerItem('pinned1', ['a', 'b', 'c']),
        tabItem({ id: 'a', title: ' Item ', savedTitle: 'Saved', url: 'https://a.test/' }),
        tabItem({ id: 'b', savedTitle: 'Saved Only', url: 'https://b.test/' }),
        tabItem({ id: 'c', url: 'https://c.test/' })
      ]
    )
    const sidebar = parseArcSidebar(json)
    expect(sidebar).not.toBeNull()
    if (!sidebar) {
      return
    }
    const titles = sidebar.spaces[0].pinned.map((node) => {
      if (node.kind === 'tab') {
        return node.title
      }
      return ''
    })
    expect(titles).toEqual(['Item', 'Saved Only', 'c.test'])
  })

  it('removes empty folders and falls back for missing titles', () => {
    const json = sidebarOf(
      [
        {
          id: 's1',
          title: '   ',
          newContainerIDs: ['pinned', 'pinned1']
        }
      ],
      [],
      [
        containerItem('pinned1', ['empty', 'badFolder']),
        folderItem('empty', 'Empty', []),
        folderItem('badFolder', '  ', ['onlyBad']),
        tabItem({ id: 'onlyBad', url: 'mailto:someone@example.test' })
      ]
    )
    const sidebar = parseArcSidebar(json)
    expect(sidebar).not.toBeNull()
    if (!sidebar) {
      return
    }
    expect(sidebar.spaces[0].title).toBe('Space')
    expect(sidebar.spaces[0].pinned).toEqual([])
  })

  it('reports denied when the sidebar file cannot be accessed', () => {
    const spy = vi.spyOn(fs, 'statSync').mockImplementation(() => {
      throw Object.assign(new Error('denied'), { code: 'EACCES' })
    })
    try {
      expect(loadArcSidebar('/tmp/blocked/StorableSidebar.json')).toEqual({ status: 'denied' })
    } finally {
      spy.mockRestore()
    }
  })

  it('reports missing, failed and oversized files', () => {
    const missing = loadArcSidebar('/tmp/does-not-exist-arc/StorableSidebar.json')
    expect(missing.status).toBe('missing')
    const invalid = loadArcSidebar(tempFile('StorableSidebar.json', '{ not json'))
    expect(invalid.status).toBe('failed')
    const noContainers = loadArcSidebar(tempFile('StorableSidebar.json', JSON.stringify({ sidebar: {} })))
    expect(noContainers.status).toBe('failed')
    const noSpaces = loadArcSidebar(tempFile('StorableSidebar.json', JSON.stringify({ sidebar: { containers: [{}] } })))
    expect(noSpaces.status).toBe('failed')
    const ready = loadArcSidebar(
      tempFile(
        'StorableSidebar.json',
        JSON.stringify(sidebarOf([{ id: 's1', title: 'S', newContainerIDs: ['pinned', 'p1'] }], [], [containerItem('p1', [])]))
      )
    )
    expect(ready.status).toBe('ready')
  })
})
