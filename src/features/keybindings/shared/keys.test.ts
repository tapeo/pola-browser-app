import { describe, expect, it } from 'vitest'
import { displayKey, isValidKeyString, normalizeInput, normalizeKeyString } from '@/features/keybindings/shared/keys'
import { computeKeymap, parseOverridesFile } from '@/features/keybindings/shared/keymap'

describe('keys', () => {
  it('normalizes modifier order', () => {
    expect(normalizeKeyString('cmd+shift+e')).toBe('Shift+Cmd+E')
    expect(normalizeKeyString('⌥⌘P')).toBe('Alt+Cmd+P')
  })
  it('reads letters from code so italian option layouts work', () => {
    const canonical = normalizeInput({ key: 'π', code: 'KeyP', control: false, alt: true, shift: false, meta: true })
    expect(canonical).toBe('Alt+Cmd+P')
  })
  it('reads punctuation from key', () => {
    const canonical = normalizeInput({ key: '[', code: 'BracketLeft', control: false, alt: false, shift: false, meta: true })
    expect(canonical).toBe('Cmd+[')
  })
  it('rejects bare keys and reserved combos', () => {
    expect(isValidKeyString('A')).toBe(false)
    expect(isValidKeyString('F5')).toBe(true)
    expect(isValidKeyString('Cmd+C')).toBe(false)
    expect(isValidKeyString('Cmd+T')).toBe(true)
  })
  it('displays mac symbols', () => {
    expect(displayKey('Alt+Cmd+P')).toBe('⌥⌘P')
    expect(displayKey('Cmd+Left')).toBe('⌘←')
  })
})

describe('computeKeymap', () => {
  const inputs = [
    { id: 'tabs.new', title: 'New tab', category: 'Tabs', defaultKeys: ['Cmd+T'], scope: 'browser' as const, order: 0 },
    { id: 'media.pip', title: 'PiP', category: 'Media', defaultKeys: ['Alt+Cmd+P'], scope: 'browser' as const, order: 1 },
    { id: 'sidePanel.toggle', title: 'Side panel', category: 'Side panel', defaultKeys: ['Shift+Cmd+E'], scope: 'browser' as const, order: 2 }
  ]

  it('lets user override win over defaults', () => {
    const map = computeKeymap(inputs, { 'tabs.new': 'Alt+Cmd+N', 'sidePanel.toggle': 'Cmd+T' })
    expect(map.keyToCommand['Alt+Cmd+N']).toBe('tabs.new')
    expect(map.keyToCommand['Cmd+T']).toBe('sidePanel.toggle')
    expect(map.commands.find((command) => command.id === 'tabs.new')?.keys).toEqual(['Alt+Cmd+N'])
  })

  it('resolves user conflicts alphabetically and reports them', () => {
    const map = computeKeymap(inputs, { 'tabs.new': 'Alt+Cmd+X', 'media.pip': 'Alt+Cmd+X' })
    expect(map.keyToCommand['Alt+Cmd+X']).toBe('media.pip')
    expect(map.commands.find((command) => command.id === 'tabs.new')?.keys).toEqual([])
    expect(map.errors.length).toBeGreaterThan(0)
  })

  it('disables command with null', () => {
    const map = computeKeymap(inputs, { 'tabs.new': null })
    expect(map.commands.find((command) => command.id === 'tabs.new')?.disabled).toBe(true)
    expect(map.keyToCommand['Cmd+T']).toBeUndefined()
  })

  it('lets a saved override take a default key and reports the conflict on the default command', () => {
    const inputs = [
      { id: 'tabs.next', title: 'Next tab', category: 'Tabs', defaultKeys: ['Alt+Cmd+Right'], scope: 'browser' as const, order: 0 },
      { id: 'tabs.switchRecent', title: 'Switch to last tab', category: 'Tabs', defaultKeys: ['Ctrl+Tab'], scope: 'browser' as const, order: 1 }
    ]
    const map = computeKeymap(inputs, { 'tabs.next': 'Ctrl+Tab' })
    expect(map.keyToCommand['Ctrl+Tab']).toBe('tabs.next')
    const switchRecent = map.commands.find((command) => command.id === 'tabs.switchRecent')
    expect(switchRecent?.keys).toEqual([])
    expect(switchRecent?.conflicts).toEqual(['Ctrl+Tab'])
  })

  it('reports invalid entries and unknown commands', () => {
    const parsed = parseOverridesFile({ 'tabs.new': 'Cmd+C', ghost: 'Alt+Cmd+G' })
    expect(parsed.errors.length).toBeGreaterThanOrEqual(1)
    const map = computeKeymap(inputs, { ...parsed.overrides, ghost: 'Alt+Cmd+G' })
    expect(map.errors.some((error) => error.commandId === 'ghost')).toBe(true)
    expect(map.keyToCommand['Cmd+T']).toBe('tabs.new')
  })
})
