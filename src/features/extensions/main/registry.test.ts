import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  enabledScopeLabel,
  extensionOptionsUrl,
  extensionProfileState,
  extensionsSchema,
  findItem,
  isEnabledIn,
  readManifestOptionsPage,
  readManifestVersion,
  removeProfileFromItems,
  type ExtensionItem
} from './registry'

function sampleItem(overrides?: Partial<ExtensionItem>): ExtensionItem {
  const base: ExtensionItem = {
    id: 'ext-1',
    source: 'folder',
    path: '/tmp/ext',
    name: 'Sample',
    disabledIn: []
  }
  return { ...base, ...overrides }
}

describe('extensions registry', () => {
  it('computes the state of an extension in a profile', () => {
    expect(extensionProfileState([], 'p1', true, true)).toBe('on')
    expect(extensionProfileState([], 'p1', false, false)).toBe('on')
    expect(extensionProfileState([], 'p1', false, true)).toBe('error')
    expect(extensionProfileState(['p1'], 'p1', true, true)).toBe('off')
    expect(extensionProfileState(['p1'], 'p1', false, false)).toBe('off')
  })

  it('labels the enabled profiles', () => {
    expect(enabledScopeLabel([], ['p1', 'p2'])).toBe('On in all profiles')
    expect(enabledScopeLabel(['p2'], ['p1', 'p2'])).toBe('On in 1 of 2 profiles')
    expect(enabledScopeLabel(['p1', 'p2', 'p3'], ['p1', 'p2', 'p3'])).toBe('Off in all profiles')
    expect(enabledScopeLabel(['deleted'], ['p1', 'p2'])).toBe('On in all profiles')
  })

  it('removes a profile from disabledIn without touching other profiles', () => {
    const items = [
      sampleItem({ id: 'a', disabledIn: ['p1', 'p2'] }),
      sampleItem({ id: 'b', disabledIn: ['p1'] })
    ]
    removeProfileFromItems(items, 'p1')
    expect(items[0].disabledIn).toEqual(['p2'])
    expect(items[1].disabledIn).toEqual([])
  })

  it('finds items and checks whether they are enabled in a profile', () => {
    const item = sampleItem({ disabledIn: ['p2'] })
    expect(findItem([item], 'ext-1')).toBe(item)
    expect(findItem([item], 'missing')).toBeUndefined()
    expect(isEnabledIn(item, 'p1')).toBe(true)
    expect(isEnabledIn(item, 'p2')).toBe(false)
  })

  it('validates the v2 slice schema', () => {
    const parsed = extensionsSchema.parse({ items: [sampleItem({ source: 'store' })] })
    expect(parsed.items).toHaveLength(1)
    expect(extensionsSchema.safeParse({ unpacked: {} }).success).toBe(false)
  })

  it('returns an empty version when the manifest is missing or invalid', () => {
    expect(readManifestVersion('/definitely/missing/folder')).toBe('')
  })

  it('reads the options page from options_ui or options_page', () => {
    const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-ext-manifest-'))
    try {
      fs.writeFileSync(
        path.join(folder, 'manifest.json'),
        JSON.stringify({ manifest_version: 3, options_page: 'legacy.html' })
      )
      expect(readManifestOptionsPage(folder)).toBe('legacy.html')
      fs.writeFileSync(
        path.join(folder, 'manifest.json'),
        JSON.stringify({ manifest_version: 3, options_ui: { page: 'settings/options.html' } })
      )
      expect(readManifestOptionsPage(folder)).toBe('settings/options.html')
      fs.writeFileSync(path.join(folder, 'manifest.json'), JSON.stringify({ manifest_version: 3 }))
      expect(readManifestOptionsPage(folder)).toBeNull()
    } finally {
      fs.rmSync(folder, { recursive: true, force: true })
    }
    expect(readManifestOptionsPage('/definitely/missing/folder')).toBeNull()
  })

  it('resolves options URLs only within the extension', () => {
    const id = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
    expect(extensionOptionsUrl(id, 'options.html')).toBe(`chrome-extension://${id}/options.html`)
    expect(extensionOptionsUrl(id, '/settings/index.html?tab=1')).toBe(
      `chrome-extension://${id}/settings/index.html?tab=1`
    )
    expect(extensionOptionsUrl(id, 'https://evil.example/options.html')).toBeNull()
    expect(extensionOptionsUrl(id, '//other.example/options.html')).toBeNull()
  })
})
