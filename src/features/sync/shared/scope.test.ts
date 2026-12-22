import { describe, expect, it } from 'vitest'
import {
  exportSettings,
  isSyncedSlice,
  isValidThemeFile,
  repairReferences,
  restoreDownloadDir,
  sanitizeDeviceName,
  sanitizeFiles,
  SYNCED_SLICES
} from './scope'
import type { RemoteSliceData } from './types'

function baseData(): RemoteSliceData {
  return {
    profiles: {
      profiles: [
        { id: 'p1', name: 'Personal', emoji: '🐸', color: 'blue', createdAt: 1 },
        { id: 'p2', name: 'Work', emoji: '🐙', color: 'green', createdAt: 2 }
      ]
    },
    tabs: {
      tabs: {
        t1: {
          id: 't1',
          profileId: 'p1',
          url: 'https://example.com',
          title: 'Example',
          favicon: '',
          pinnedUrl: '',
          pinnedFavicon: '',
          history: null,
          lastActiveAt: 10
        }
      }
    },
    spaces: {
      spaces: [
        { id: 's1', name: 'Home', emoji: '🏠', defaultProfileId: 'p1' },
        { id: 's2', name: 'Work', emoji: '💼', defaultProfileId: 'p2' }
      ],
      folders: [{ id: 'f1', spaceId: 's1', name: 'Folder', collapsed: false, order: 0, parentId: null }],
      placements: {
        t1: { kind: 'regular', spaceId: 's1', folderId: 'f1', order: 0 }
      },
      activeSpaceId: 's1',
      activeTabIdBySpace: { s1: 't1' }
    },
    themes: { mode: 'system', lightId: 'system', darkId: 'system' },
    panel: { url: '', profileId: 'p1', width: 400, open: false },
    settings: {
      language: 'system',
      searchEngine: 'google',
      customSearchUrl: '',
      downloadDir: '/wrong',
      downloadPrompt: 'confirm',
      sidebarWidth: 268,
      sidebarVisible: true,
      suggestionsEnabled: true,
      statisticsEnabled: true,
      historyEnabled: true,
      linkPreviewAuto: true
    }
  }
}

describe('sync scope', () => {
  it('keeps the allowlist stable', () => {
    expect([...SYNCED_SLICES]).toEqual(['profiles', 'tabs', 'spaces', 'themes', 'panel', 'settings'])
    expect(isSyncedSlice('tabs')).toBe(true)
    expect(isSyncedSlice('permissions')).toBe(false)
  })

  it('sanitizes device names', () => {
    expect(sanitizeDeviceName('  Alice\u0000’s   MacBook \n')).toBe('Alice’s MacBook')
    expect(sanitizeDeviceName('   ')).toBe('This Mac')
    expect(sanitizeDeviceName('x'.repeat(100)).length).toBe(64)
  })

  it('strips and restores downloadDir', () => {
    const data = baseData()
    const exported = exportSettings(data.settings)
    expect(exported.downloadDir).toBe('')
    const restored = restoreDownloadDir(exported, '/local/downloads')
    expect(restored.downloadDir).toBe('/local/downloads')
  })

  it('accepts only valid theme files and shortcuts', () => {
    expect(isValidThemeFile('mine.json', '{"name":"Mine"}')).toBe(true)
    expect(isValidThemeFile('theme.schema.json', '{}')).toBe(false)
    expect(isValidThemeFile('.hidden.json', '{}')).toBe(false)
    expect(isValidThemeFile('broken.json', '{oops')).toBe(false)
    expect(isValidThemeFile('list.json', '[1,2]')).toBe(false)
    const files = sanitizeFiles({
      themes: { 'ok.json': '{"name":"Ok"}', 'bad.json': '[]' },
      keybindings: '{broken'
    })
    expect(Object.keys(files.themes)).toEqual(['ok.json'])
    expect(files.keybindings).toBeNull()
  })

  it('repairs dangling references and restores downloadDir', () => {
    const data = baseData()
    data.tabs.tabs.t2 = {
      id: 't2',
      profileId: 'missing',
      url: 'https://other.example',
      title: '',
      favicon: '',
      pinnedUrl: '',
      pinnedFavicon: '',
      history: null,
      lastActiveAt: 11
    }
    data.spaces.placements.t2 = { kind: 'regular', spaceId: 'nope', folderId: null, order: 1 }
    data.spaces.placements.ghost = { kind: 'regular', spaceId: 's1', folderId: null, order: 2 }
    data.spaces.placements.t1 = { kind: 'essential', spaceId: 's1', folderId: 'f1', order: 0 }
    data.panel.profileId = 'missing'
    data.spaces.activeSpaceId = 'nope'
    data.spaces.activeTabIdBySpace = { nope: 't1', s1: 'ghost' }

    const result = repairReferences(data, '/local/dl')
    expect(result.ok).toBe(true)
    if (!result.ok) {
      return
    }
    expect(result.data.tabs.tabs.t2.profileId).toBe('p1')
    expect(result.data.spaces.placements.t1).toEqual({ kind: 'essential', spaceId: null, folderId: null, order: 0 })
    expect(result.data.spaces.placements.t2).toBeUndefined()
    expect(result.data.spaces.placements.ghost).toBeUndefined()
    expect(result.data.panel.profileId).toBe('p1')
    expect(result.data.spaces.activeSpaceId).toBe('s1')
    expect(result.data.spaces.activeTabIdBySpace).toEqual({ s1: null })
    expect(result.data.settings.downloadDir).toBe('/local/dl')
    expect(result.warnings.length).toBeGreaterThan(0)
  })

  it('rejects a remote copy with no profiles', () => {
    const data = baseData()
    data.profiles.profiles = []
    const result = repairReferences(data, '')
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toBe('The Drive copy has no profiles.')
    }
  })
})
