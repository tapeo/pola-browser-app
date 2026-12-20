import type { PolaPlatform } from './platform'
import type { KeybindingsView } from './types'

const MAC_TOKENS: Record<string, string> = {
  Left: '←',
  Right: '→',
  Up: '↑',
  Down: '↓',
  Space: '␣',
  Tab: '⇥',
  Enter: '↩',
  Escape: '⎋',
  Backspace: '⌫',
  Delete: '⌦',
  PageUp: '⇞',
  PageDown: '⇟',
  Home: '↖',
  End: '↘'
}

const TEXT_TOKENS: Record<string, string> = {
  Left: '←',
  Right: '→',
  Up: '↑',
  Down: '↓',
  Space: 'Space',
  Tab: 'Tab',
  Enter: 'Enter',
  Escape: 'Esc',
  Backspace: 'Backspace',
  Delete: 'Del',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  Home: 'Home',
  End: 'End'
}

export function formatShortcutKey(raw: string, platform: PolaPlatform): string {
  const parts = raw.split('+').map((part) => part.trim()).filter(Boolean)
  if (parts.length === 0) {
    return raw
  }
  const token = parts[parts.length - 1]
  const modifiers = new Set(parts.slice(0, -1).map((mod) => mod.toLowerCase()))
  const ctrl = modifiers.has('ctrl') || modifiers.has('control')
  const alt = modifiers.has('alt') || modifiers.has('option')
  const shift = modifiers.has('shift')
  const cmd = modifiers.has('cmd') || modifiers.has('command') || modifiers.has('meta')
  if (platform === 'darwin') {
    let text = ''
    if (ctrl) {
      text += '⌃'
    }
    if (alt) {
      text += '⌥'
    }
    if (shift) {
      text += '⇧'
    }
    if (cmd) {
      text += '⌘'
    }
    return text + (MAC_TOKENS[token] ?? token)
  }
  const textParts: string[] = []
  if (ctrl) {
    textParts.push('Ctrl')
  }
  if (alt) {
    textParts.push('Alt')
  }
  if (shift) {
    textParts.push('Shift')
  }
  if (cmd) {
    textParts.push('Cmd')
  }
  textParts.push(TEXT_TOKENS[token] ?? token)
  return textParts.join('+')
}

export function commandShortcut(
  keybindings: KeybindingsView | undefined,
  commandId: string,
  platform: PolaPlatform
): string | null {
  const command = keybindings?.commands.find((item) => item.id === commandId)
  if (!command || command.disabled || command.keys.length === 0) {
    return null
  }
  return formatShortcutKey(command.keys[0], platform)
}

export function withShortcutTitle(label: string, shortcut: string | null): string {
  if (!shortcut) {
    return label
  }
  return `${label} (${shortcut})`
}
