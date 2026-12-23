import { describe, expect, it } from 'vitest'
import { computeKeymap } from './keymap'
import { displayKey, isAltGrInput, isValidKeyString, normalizeInput, toElectronAccelerator } from './keys'
import { keybindingsProfileFor, resolveDefaultKeys } from './platform'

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
    expect(isValidKeyString('Ctrl+Shift+Z', 'win32')).toBe(false)
    expect(isValidKeyString('Alt+F4', 'win32')).toBe(false)
    expect(isValidKeyString('Cmd+C', 'win32')).toBe(true)
    expect(displayKey('Ctrl+Shift+E', 'win32')).toBe('Ctrl+Shift+E')
    expect(displayKey('Alt+Left', 'win32')).toBe('Alt+←')
    expect(displayKey('Delete', 'win32')).toBe('Del')
    expect(toElectronAccelerator('Cmd+Shift+E', 'win32')).toBe('Control+Shift+E')
  })

  it('uses a Windows-based profile on Linux', () => {
    const profile = keybindingsProfileFor('linux')
    expect(profile.closeWindowKey).toBe('Ctrl+W')
    expect(profile.displayStyle).toBe('text')
    expect(profile.cmdAccelerator).toBe('Control')
    expect(isValidKeyString('Ctrl+C', 'linux')).toBe(false)
    expect(resolveDefaultKeys('private.newTab', 'Shift+Cmd+N', 'linux')).toEqual(['Ctrl+Shift+N'])
    expect(resolveDefaultKeys('tabs.back', 'Cmd+[', 'linux')).toEqual(['Alt+Left'])
    expect(resolveDefaultKeys('downloads.togglePanel', 'Alt+Cmd+L', 'linux')).toEqual(['Ctrl+J'])
  })

  it('gives the reading view a free shortcut on every platform', () => {
    expect(resolveDefaultKeys('reader.toggle', 'Alt+Cmd+R', 'darwin')).toEqual(['Alt+Cmd+R'])
    expect(resolveDefaultKeys('reader.toggle', 'Alt+Cmd+R', 'win32')).toEqual(['F9'])
    expect(resolveDefaultKeys('reader.toggle', 'Alt+Cmd+R', 'linux')).toEqual(['F9'])
    expect(isValidKeyString('Alt+Cmd+R', 'darwin')).toBe(true)
    expect(isValidKeyString('F9', 'win32')).toBe(true)
  })

  it('resolves collision-free idiomatic default shortcuts on Windows', () => {
    const registered: Array<{ id: string; defaultKeys: string | string[] }> = [
      { id: 'tabs.new', defaultKeys: 'Cmd+T' },
      { id: 'private.newTab', defaultKeys: 'Shift+Cmd+N' },
      { id: 'navigation.focusUrl', defaultKeys: 'Cmd+L' },
      { id: 'tabs.closeOrUnload', defaultKeys: 'Cmd+W' },
      { id: 'tabs.reopenClosed', defaultKeys: 'Shift+Cmd+T' },
      { id: 'tabs.pinToggle', defaultKeys: 'Cmd+D' },
      { id: 'tabs.reload', defaultKeys: 'Cmd+R' },
      { id: 'tabs.hardReload', defaultKeys: 'Shift+Cmd+R' },
      { id: 'reader.toggle', defaultKeys: 'Alt+Cmd+R' },
      { id: 'tabs.back', defaultKeys: 'Cmd+[' },
      { id: 'tabs.forward', defaultKeys: 'Cmd+]' },
      { id: 'tabs.switchRecent', defaultKeys: 'Ctrl+Tab' },
      { id: 'tabs.next', defaultKeys: 'Alt+Cmd+Right' },
      { id: 'tabs.prev', defaultKeys: 'Alt+Cmd+Left' },
      { id: 'find.open', defaultKeys: 'Cmd+F' },
      { id: 'find.next', defaultKeys: 'Cmd+G' },
      { id: 'find.prev', defaultKeys: 'Shift+Cmd+G' },
      { id: 'tabs.zoomIn', defaultKeys: ['Cmd+=', 'Shift+Cmd+='] },
      { id: 'tabs.zoomOut', defaultKeys: 'Cmd+-' },
      { id: 'tabs.zoomReset', defaultKeys: 'Cmd+0' },
      { id: 'shell.toggleSidebar', defaultKeys: 'Ctrl+Cmd+S' },
      { id: 'sidePanel.toggle', defaultKeys: 'Shift+Cmd+E' },
      { id: 'media.pip', defaultKeys: 'Alt+Cmd+P' },
      { id: 'downloads.togglePanel', defaultKeys: 'Alt+Cmd+L' },
      { id: 'tabs.devtools', defaultKeys: 'Alt+Cmd+I' },
      { id: 'shell.openSettings', defaultKeys: 'Cmd+,' }
    ]
    for (let index = 1; index <= 9; index += 1) {
      registered.push({ id: `tabs.activate${index}`, defaultKeys: `Cmd+${index}` })
      registered.push({ id: `spaces.activate${index}`, defaultKeys: `Ctrl+${index}` })
    }

    const inputs = registered.map((item, order) => ({
      id: item.id,
      title: item.id,
      category: 'Test',
      defaultKeys: resolveDefaultKeys(item.id, item.defaultKeys, 'win32'),
      scope: 'browser' as const,
      order
    }))
    const map = computeKeymap(inputs, {}, 'win32')
    expect(map.errors).toEqual([])
    for (const command of map.commands) {
      expect(command.conflicts).toEqual([])
      expect(command.keys.length).toBeGreaterThan(0)
      for (const key of command.keys) {
        expect(key.startsWith('Ctrl+Alt+')).toBe(false)
      }
    }
    expect(resolveDefaultKeys('tabs.activate1', 'Cmd+1', 'win32')).toEqual(['Ctrl+1'])
    expect(resolveDefaultKeys('spaces.activate1', 'Ctrl+1', 'win32')).toEqual(['Alt+1'])
    expect(resolveDefaultKeys('shell.toggleSidebar', 'Ctrl+Cmd+S', 'win32')).toEqual(['Ctrl+Shift+S'])
    expect(resolveDefaultKeys('downloads.togglePanel', 'Alt+Cmd+L', 'win32')).toEqual(['Ctrl+J'])
    expect(resolveDefaultKeys('tabs.devtools', 'Alt+Cmd+I', 'win32')).toEqual(['Ctrl+Shift+I', 'F12'])
    expect(resolveDefaultKeys('private.newTab', 'Shift+Cmd+N', 'win32')).toEqual(['Ctrl+Shift+N'])
    expect(resolveDefaultKeys('tabs.back', 'Cmd+[', 'win32')).toEqual(['Alt+Left'])
    expect(resolveDefaultKeys('tabs.forward', 'Cmd+]', 'win32')).toEqual(['Alt+Right'])
    expect(resolveDefaultKeys('tabs.next', 'Alt+Cmd+Right', 'win32')).toEqual(['Ctrl+PageDown'])
    expect(resolveDefaultKeys('media.pip', 'Alt+Cmd+P', 'win32')).toEqual(['Alt+Shift+P'])
  })

  it('ignores AltGr combinations on Windows without blocking normal Ctrl+Alt shortcuts', () => {
    const altGrAt = { key: '@', code: 'Semicolon', control: true, alt: true, shift: false, meta: false, altGraph: true }
    expect(isAltGrInput(altGrAt, 'win32')).toBe(true)
    expect(normalizeInput(altGrAt, 'win32')).toBeNull()

    const euro = { key: '€', code: 'KeyE', control: true, alt: true, shift: false, meta: false }
    expect(isAltGrInput(euro, 'win32')).toBe(true)
    expect(normalizeInput(euro, 'win32')).toBeNull()

    const deliberate = { key: 's', code: 'KeyS', control: true, alt: true, shift: false, meta: false, altGraph: false }
    expect(isAltGrInput(deliberate, 'win32')).toBe(false)
    expect(normalizeInput(deliberate, 'win32')).toBe('Ctrl+Alt+S')
  })

  it('ignores AltGr combinations on Linux', () => {
    const altGrAt = { key: '@', code: 'Semicolon', control: true, alt: true, shift: false, meta: false, altGraph: true }
    expect(isAltGrInput(altGrAt, 'linux')).toBe(true)
    expect(normalizeInput(altGrAt, 'linux')).toBeNull()

    const euro = { key: '€', code: 'KeyE', control: true, alt: true, shift: false, meta: false }
    expect(isAltGrInput(euro, 'linux')).toBe(true)
    expect(normalizeInput(euro, 'linux')).toBeNull()

    const deliberate = { key: 's', code: 'KeyS', control: true, alt: true, shift: false, meta: false, altGraph: false }
    expect(isAltGrInput(deliberate, 'linux')).toBe(false)
    expect(normalizeInput(deliberate, 'linux')).toBe('Ctrl+Alt+S')
  })
})
