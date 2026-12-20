import { describe, expect, it } from 'vitest'
import { displayKey, displayKeys, isValidKeyString, toElectronAccelerator } from './keys'
import { keybindingsProfileFor } from './platform'

describe('keybindings profiles', () => {
  it('uses macOS symbols and reserved keys on darwin', () => {
    const profile = keybindingsProfileFor('darwin')
    expect(profile.closeWindowKey).toBe('Cmd+W')
    expect(profile.reservedKeys).toContain('Cmd+Q')
    expect(isValidKeyString('Cmd+C', 'darwin')).toBe(false)
    expect(isValidKeyString('Ctrl+C', 'darwin')).toBe(true)
    expect(displayKey('Alt+Cmd+P', 'darwin')).toBe('⌥⌘P')
    expect(toElectronAccelerator('Shift+Cmd+E', 'darwin')).toBe('Command+Shift+E')
  })

  it('uses Windows labels and reserved keys on win32', () => {
    const profile = keybindingsProfileFor('win32')
    expect(profile.closeWindowKey).toBe('Ctrl+W')
    expect(isValidKeyString('Ctrl+C', 'win32')).toBe(false)
    expect(isValidKeyString('Alt+F4', 'win32')).toBe(false)
    expect(isValidKeyString('Cmd+C', 'win32')).toBe(true)
    expect(displayKey('Ctrl+Shift+E', 'win32')).toBe('Ctrl+Shift+E')
    expect(displayKey('Alt+Left', 'win32')).toBe('Alt+←')
    expect(displayKey('Delete', 'win32')).toBe('Del')
    expect(displayKeys(['Ctrl+J', 'Alt+Left'], 'win32')).toBe('Ctrl+J  Alt+←')
    expect(toElectronAccelerator('Cmd+Shift+E', 'win32')).toBe('Control+Shift+E')
  })
})
