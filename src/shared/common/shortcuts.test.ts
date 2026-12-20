import { describe, expect, it } from 'vitest'
import type { KeybindingsView } from './types'
import { commandShortcut, formatShortcutKey, withShortcutTitle } from './shortcuts'

const SAMPLE_KEYBINDINGS: KeybindingsView = {
  commands: [
    {
      id: 'tabs.new',
      title: 'New tab',
      category: 'Tabs',
      keys: ['Ctrl+T'],
      defaultKeys: ['Ctrl+T'],
      overridden: false,
      disabled: false,
      conflicts: []
    },
    {
      id: 'sidePanel.toggle',
      title: 'Side panel',
      category: 'Side panel',
      keys: ['Shift+Cmd+E'],
      defaultKeys: ['Shift+Cmd+E'],
      overridden: false,
      disabled: false,
      conflicts: []
    },
    {
      id: 'media.pip',
      title: 'Picture-in-Picture',
      category: 'Media',
      keys: [],
      defaultKeys: ['Alt+Shift+P'],
      overridden: true,
      disabled: true,
      conflicts: []
    }
  ],
  errors: [],
  capturing: false,
  filePath: ''
}

describe('shared shortcut formatting', () => {
  it('formats shortcuts for macOS symbols and Windows text', () => {
    expect(formatShortcutKey('Shift+Cmd+E', 'darwin')).toBe('⇧⌘E')
    expect(formatShortcutKey('Alt+Cmd+L', 'darwin')).toBe('⌥⌘L')
    expect(formatShortcutKey('Ctrl+Shift+E', 'win32')).toBe('Ctrl+Shift+E')
    expect(formatShortcutKey('Alt+Left', 'win32')).toBe('Alt+←')
  })

  it('reads active command shortcuts and omits disabled commands', () => {
    expect(commandShortcut(SAMPLE_KEYBINDINGS, 'tabs.new', 'win32')).toBe('Ctrl+T')
    expect(commandShortcut(SAMPLE_KEYBINDINGS, 'sidePanel.toggle', 'darwin')).toBe('⇧⌘E')
    expect(commandShortcut(SAMPLE_KEYBINDINGS, 'media.pip', 'win32')).toBeNull()
    expect(commandShortcut(SAMPLE_KEYBINDINGS, 'unknown.cmd', 'win32')).toBeNull()
  })

  it('builds titles with optional shortcut suffixes', () => {
    expect(withShortcutTitle('Side panel', 'Ctrl+Shift+E')).toBe('Side panel (Ctrl+Shift+E)')
    expect(withShortcutTitle('Side panel', null)).toBe('Side panel')
  })
})
