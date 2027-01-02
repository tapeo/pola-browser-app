import { describe, expect, it } from 'vitest'
import { buildTabMenuItems, type TabMenuItem, type TabMenuInput } from './tabContextMenu'

function baseInput(overrides?: Partial<TabMenuInput>): TabMenuInput {
  const base: TabMenuInput = {
    tabId: 't1',
    kind: 'regular',
    muted: false,
    hasAudio: false,
    canPictureInPicture: false,
    loaded: true,
    canResetPinnedUrl: true,
    canSetPinnedUrl: true,
    canEditPinnedUrl: true,
    canReloadIcon: true,
    canOpenSiteSettings: true,
    profiles: [
      { id: 'p1', name: 'Default' },
      { id: 'p2', name: 'Work' }
    ],
    currentProfileId: 'p1',
    otherSpaces: [{ id: 's2', label: '💼 Work' }]
  }
  if (overrides) {
    return { ...base, ...overrides }
  }
  return base
}

function labels(items: TabMenuItem[]): string[] {
  const result: string[] = []
  for (const item of items) {
    if (item.type === 'separator') {
      result.push('|')
    } else {
      result.push(item.label)
    }
  }
  return result
}

function groups(items: TabMenuItem[]): TabMenuItem[][] {
  const result: TabMenuItem[][] = [[]]
  for (const item of items) {
    if (item.type === 'separator') {
      result.push([])
      continue
    }
    const last = result[result.length - 1]
    if (last) {
      last.push(item)
    }
  }
  return result
}

function findItem(items: TabMenuItem[], label: string): TabMenuItem | undefined {
  for (const item of items) {
    if (item.type === 'separator') {
      continue
    }
    if (item.label === label) {
      return item
    }
  }
  return undefined
}

function enabledOf(items: TabMenuItem[], label: string): boolean | undefined {
  const item = findItem(items, label)
  if (!item) {
    return undefined
  }
  if (item.type === 'separator' || item.type === 'newFolder' || item.type === 'radio' || item.type === 'checkbox') {
    return undefined
  }
  return item.enabled
}

describe('tab context menu', () => {
  it('offers to assign the site of a web tab to a profile', () => {
    const item = findItem(buildTabMenuItems(baseInput({ siteName: 'example.com', siteProfileId: 'p2' })), 'Always open example.com in')
    expect(item?.type).toBe('submenu')
    if (item?.type !== 'submenu') {
      return
    }
    expect(labels(item.items)).toEqual(['No rule', 'Default', 'Work'])
    expect(item.items.map((child) => child.type === 'radio' && child.checked)).toEqual([false, false, true])
    expect(item.items[0]).toMatchObject({ commandId: 'profiles.removeSiteProfile', args: { host: 'example.com' } })
    expect(item.items[1]).toMatchObject({ commandId: 'tabs.openSiteInProfile', args: { tabId: 't1', profileId: 'p1' } })
  })

  it('hides the site rule where it cannot apply', () => {
    const single = [{ id: 'p1', name: 'Default' }]
    const hidden = [
      baseInput(),
      baseInput({ siteName: 'example.com', privateTab: true }),
      baseInput({ siteName: 'example.com', profiles: single })
    ]
    for (const input of hidden) {
      expect(findItem(buildTabMenuItems(input), 'Always open example.com in')).toBeUndefined()
    }
    const kept = buildTabMenuItems(baseInput({ siteName: 'example.com', profiles: single, siteProfileId: 'p1' }))
    expect(findItem(kept, 'Always open example.com in')).toBeDefined()
  })

  it('orders items for a regular tab without audio or Picture-in-Picture', () => {
    const items = buildTabMenuItems(baseInput({ kind: 'regular' }))
    expect(labels(items)).toEqual([
      'Change profile',
      'Private tab',
      'Reload icon',
      '|',
      'Open in new window',
      '|',
      'Pin to space',
      'Add to essentials',
      'Move to space',
      'Move to new folder',
      '|',
      'Site settings…',
      '|',
      'Close'
    ])
  })

  it('orders items for a pinned tab with audio and Picture-in-Picture', () => {
    const items = buildTabMenuItems(
      baseInput({ kind: 'pinned', hasAudio: true, canPictureInPicture: true })
    )
    expect(labels(items)).toEqual([
      'Reset to pinned URL',
      'Use current page as pinned URL',
      'Edit pinned URL…',
      '|',
      'Mute tab',
      'Picture-in-Picture',
      'Change profile',
      'Open in a private tab',
      'Reload icon',
      '|',
      'Open in new window',
      '|',
      'Unpin',
      'Add to essentials',
      'Move to space',
      'Move to new folder',
      '|',
      'Site settings…',
      '|',
      'Unload',
      'Close'
    ])
  })

  it('orders items for an essential tab', () => {
    const items = buildTabMenuItems(baseInput({ kind: 'essential' }))
    expect(labels(items)).toEqual([
      'Reset to pinned URL',
      'Use current page as pinned URL',
      'Edit pinned URL…',
      '|',
      'Change profile',
      'Open in a private tab',
      'Reload icon',
      '|',
      'Open in new window',
      '|',
      'Pin to space',
      'Remove from essentials',
      '|',
      'Site settings…',
      '|',
      'Unload',
      'Close'
    ])
  })

  it('offers opening a copy in a new window for non-private tabs', () => {
    const regular = buildTabMenuItems(baseInput({ kind: 'regular' }))
    expect(findItem(regular, 'Open in new window')).toMatchObject({ commandId: 'tabs.openInNewWindow' })
    const privateTab = buildTabMenuItems(baseInput({ kind: 'regular', privateTab: true }))
    expect(findItem(privateTab, 'Open in new window')).toBeUndefined()
  })

  it('shows Unmute tab when the tab is muted', () => {
    const items = buildTabMenuItems(baseInput({ kind: 'pinned', hasAudio: true, muted: true }))
    const mute = findItem(items, 'Unmute tab')
    expect(mute).toBeDefined()
    expect(findItem(items, 'Mute tab')).toBeUndefined()
  })

  it('sets enabled flags from the input', () => {
    const pinned = buildTabMenuItems(
      baseInput({
        kind: 'pinned',
        loaded: false,
        canResetPinnedUrl: false,
        canSetPinnedUrl: false,
        canEditPinnedUrl: false,
        otherSpaces: []
      })
    )
    expect(enabledOf(pinned, 'Unload')).toBe(false)
    expect(enabledOf(pinned, 'Reset to pinned URL')).toBe(false)
    expect(enabledOf(pinned, 'Use current page as pinned URL')).toBe(false)
    expect(enabledOf(pinned, 'Edit pinned URL…')).toBe(false)
    expect(enabledOf(pinned, 'Move to space')).toBe(false)
    expect(enabledOf(pinned, 'Close')).toBe(true)

    const essential = buildTabMenuItems(
      baseInput({ kind: 'essential', loaded: true, otherSpaces: [] })
    )
    expect(enabledOf(essential, 'Unload')).toBe(true)
    expect(enabledOf(essential, 'Reset to pinned URL')).toBe(true)
    expect(enabledOf(essential, 'Use current page as pinned URL')).toBe(true)
    expect(enabledOf(essential, 'Edit pinned URL…')).toBe(true)
    expect(enabledOf(pinned, 'Site settings…')).toBe(true)
    const withoutSite = buildTabMenuItems(baseInput({ canOpenSiteSettings: false }))
    expect(enabledOf(withoutSite, 'Site settings…')).toBe(false)
  })

  it('keeps the shared tab, site and end groups identical across kinds', () => {
    const input = baseInput({ hasAudio: true, canPictureInPicture: true })
    const pinned = groups(buildTabMenuItems({ ...input, kind: 'pinned' }))
    const essential = groups(buildTabMenuItems({ ...input, kind: 'essential' }))
    expect(pinned[1]).toEqual(essential[1])
    expect(pinned[2]).toEqual(essential[2])
    expect(pinned[4]).toEqual(essential[4])
    expect(pinned[5]).toEqual(essential[5])
  })

  it('offers audio, icon reload, private toggle and close actions for a private tab', () => {
    const items = buildTabMenuItems(
      baseInput({ kind: 'regular', privateTab: true, hasAudio: true, canPictureInPicture: true })
    )
    expect(labels(items)).toEqual([
      'Mute tab',
      'Picture-in-Picture',
      'Private tab',
      'Reload icon',
      '|',
      'Site settings…',
      '|',
      'Close'
    ])
    const toggle = findItem(items, 'Private tab')
    expect(toggle).toMatchObject({ type: 'checkbox', checked: true, commandId: 'tabs.setPrivate' })
  })

  it('shows Close all private tabs when more than one private tab exists', () => {
    const items = buildTabMenuItems(baseInput({ kind: 'regular', privateTab: true, privateTabCount: 2 }))
    expect(findItem(items, 'Close all private tabs')).toMatchObject({ commandId: 'private.closeSession' })
    const single = buildTabMenuItems(baseInput({ kind: 'regular', privateTab: true, privateTabCount: 1 }))
    expect(findItem(single, 'Close all private tabs')).toBeUndefined()
  })

  it('opens a private copy for pinned and essential tabs', () => {
    const pinned = buildTabMenuItems(baseInput({ kind: 'pinned' }))
    expect(findItem(pinned, 'Open in a private tab')).toMatchObject({ commandId: 'tabs.openInPrivateTab' })
    const essential = buildTabMenuItems(baseInput({ kind: 'essential' }))
    expect(findItem(essential, 'Open in a private tab')).toMatchObject({ commandId: 'tabs.openInPrivateTab' })
  })

  it('shows Show in this window only when the tab is open in another window', () => {
    const here = buildTabMenuItems(baseInput({ inOtherWindow: true }))
    expect(findItem(here, 'Show in this window')).toMatchObject({ commandId: 'tabs.showInWindow' })
    const alone = buildTabMenuItems(baseInput())
    expect(findItem(alone, 'Show in this window')).toBeUndefined()
  })

  it('never places separators at the edges or back to back', () => {
    const kinds: TabMenuInput['kind'][] = ['regular', 'pinned', 'essential']
    for (const kind of kinds) {
      const items = buildTabMenuItems(baseInput({ kind }))
      const first = items[0]
      const last = items[items.length - 1]
      expect(first?.type).not.toBe('separator')
      expect(last?.type).not.toBe('separator')
      for (let index = 1; index < items.length; index += 1) {
        const previous = items[index - 1]
        const current = items[index]
        const bothSeparators = previous?.type === 'separator' && current?.type === 'separator'
        expect(bothSeparators).toBe(false)
      }
    }
  })
})
