import { describe, expect, it } from 'vitest'
import type { ExtensionInfo } from '@/shared/common/types'
import type { ExtensionAction } from '@/shared/renderer/global'
import {
  actionIconUrl,
  extensionActionName,
  resolveActionForTab,
  sortActionsByName
} from './actionsStore'

function extension(id: string, name: string): ExtensionInfo {
  return {
    id,
    name,
    version: '1.0',
    source: 'store',
    path: '',
    available: true,
    hasOptions: false,
    profiles: {}
  }
}

function action(id: string, title: string): ExtensionAction {
  return { id, title, tabs: {} }
}

describe('extension action helpers', () => {
  it('prefers tab values over global values', () => {
    const item: ExtensionAction = {
      id: 'ext',
      title: 'Global title',
      text: 'global',
      color: '#ff0000',
      iconModified: 10,
      tabs: {
        '42': {
          title: 'Tab title',
          text: '7',
          color: '#00ff00',
          iconModified: 99
        }
      }
    }
    expect(resolveActionForTab(item, 42)).toEqual({
      id: 'ext',
      title: 'Tab title',
      text: '7',
      color: '#00ff00',
      iconModified: 99
    })
  })

  it('keeps an empty tab badge and falls back for missing tab fields', () => {
    const item: ExtensionAction = {
      id: 'ext',
      title: 'Global title',
      text: 'global',
      color: '#ff0000',
      tabs: {
        '42': { text: '' }
      }
    }
    expect(resolveActionForTab(item, 42)).toEqual({
      id: 'ext',
      title: 'Global title',
      text: '',
      color: '#ff0000',
      iconModified: undefined
    })
  })
})

describe('actionIconUrl', () => {
  it('builds the icon url without an icon modification time', () => {
    expect(actionIconUrl('ext', 42, 'persist:profile-p1')).toBe(
      'crx://extension-icon/ext/32/2?tabId=42&partition=persist%3Aprofile-p1'
    )
  })

  it('appends the icon modification time when present', () => {
    expect(actionIconUrl('ext', 42, 'persist:profile-p1', 99)).toBe(
      'crx://extension-icon/ext/32/2?tabId=42&partition=persist%3Aprofile-p1&t=99'
    )
  })
})

describe('extension action names', () => {
  it('uses the extension name, then the action title, then the id', () => {
    const extensions = [extension('ext', 'Reading List')]
    expect(extensionActionName(action('ext', 'Action title'), extensions)).toBe('Reading List')
    expect(extensionActionName(action('missing', 'Action title'), extensions)).toBe('Action title')
    expect(extensionActionName(action('missing', ''), extensions)).toBe('missing')
  })

  it('sorts actions by display name without case sensitivity', () => {
    const extensions = [extension('b', 'beta'), extension('a', 'Alpha')]
    const sorted = sortActionsByName(
      [action('b', ''), action('c', 'Charlie'), action('a', '')],
      extensions
    )
    expect(sorted.map((item) => item.id)).toEqual(['a', 'b', 'c'])
  })
})
