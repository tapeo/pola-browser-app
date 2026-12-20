import type { PolaPlatform } from '@/shared/common/platform'
import { keybindingsProfileFor } from './platform'

export interface KeyInput {
  key: string
  code: string
  control: boolean
  alt: boolean
  shift: boolean
  meta: boolean
  altGraph?: boolean
}

export interface ParsedKey {
  ctrl: boolean
  alt: boolean
  shift: boolean
  cmd: boolean
  token: string
  canonical: string
}

const CODE_TOKENS: Record<string, string> = {
  ArrowLeft: 'Left',
  ArrowRight: 'Right',
  ArrowUp: 'Up',
  ArrowDown: 'Down',
  Space: 'Space',
  Tab: 'Tab',
  Enter: 'Enter',
  NumpadEnter: 'Enter',
  Escape: 'Escape',
  Backspace: 'Backspace',
  Delete: 'Delete',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Semicolon: ';',
  Quote: "'",
  Comma: ',',
  Period: '.',
  Slash: '/',
  Backquote: '`',
  Minus: '-',
  Equal: '=',
  NumpadAdd: '=',
  NumpadSubtract: '-',
  NumpadMultiply: '*',
  NumpadDivide: '/',
  NumpadDecimal: '.'
}

const NAMED_CANONICAL: Record<string, string> = {
  left: 'Left',
  right: 'Right',
  up: 'Up',
  down: 'Down',
  space: 'Space',
  tab: 'Tab',
  enter: 'Enter',
  return: 'Enter',
  escape: 'Escape',
  esc: 'Escape',
  backspace: 'Backspace',
  delete: 'Delete',
  home: 'Home',
  end: 'End',
  pageup: 'PageUp',
  pagedown: 'PageDown'
}

function canonicalizeToken(raw: string): string | null {
  const token = raw.trim()
  if (!token) {
    return null
  }
  if (/^[a-zA-Z]$/.test(token)) {
    return token.toUpperCase()
  }
  if (/^[0-9]$/.test(token)) {
    return token
  }
  const fMatch = /^f([1-9]|1[0-9]|20)$/i.exec(token)
  if (fMatch) {
    return `F${fMatch[1]}`
  }
  const named = NAMED_CANONICAL[token.toLowerCase()]
  if (named) {
    return named
  }
  if (/^[!-~]$/.test(token)) {
    return token
  }
  return null
}

function buildCanonical(ctrl: boolean, alt: boolean, shift: boolean, cmd: boolean, token: string): string {
  const parts: string[] = []
  if (ctrl) {
    parts.push('Ctrl')
  }
  if (alt) {
    parts.push('Alt')
  }
  if (shift) {
    parts.push('Shift')
  }
  if (cmd) {
    parts.push('Cmd')
  }
  parts.push(token)
  return parts.join('+')
}

const SYMBOL_MODIFIERS: Record<string, 'ctrl' | 'alt' | 'shift' | 'cmd'> = {
  '⌃': 'ctrl',
  '⌥': 'alt',
  '⇧': 'shift',
  '⌘': 'cmd'
}

function parseSymbolNotation(raw: string): ParsedKey | null {
  let ctrl = false
  let alt = false
  let shift = false
  let cmd = false
  let index = 0
  while (index < raw.length) {
    const modifier = SYMBOL_MODIFIERS[raw[index]]
    if (!modifier) {
      break
    }
    if (modifier === 'ctrl') {
      ctrl = true
    } else if (modifier === 'alt') {
      alt = true
    } else if (modifier === 'shift') {
      shift = true
    } else {
      cmd = true
    }
    index += 1
  }
  const token = canonicalizeToken(raw.slice(index))
  if (!token) {
    return null
  }
  return { ctrl, alt, shift, cmd, token, canonical: buildCanonical(ctrl, alt, shift, cmd, token) }
}

export function parseKeyString(raw: string): ParsedKey | null {
  if (typeof raw !== 'string') {
    return null
  }
  if (!raw.includes('+') && /[⌃⌥⇧⌘]/.test(raw)) {
    return parseSymbolNotation(raw.trim())
  }
  const parts = raw.trim().split('+')
  if (raw.trim().endsWith('++')) {
    return null
  }
  if (parts.length === 0) {
    return null
  }
  const tokenRaw = parts[parts.length - 1]
  const token = canonicalizeToken(tokenRaw)
  if (!token) {
    return null
  }
  let ctrl = false
  let alt = false
  let shift = false
  let cmd = false
  for (const modifierRaw of parts.slice(0, -1)) {
    const modifier = modifierRaw.trim().toLowerCase()
    if (modifier === 'ctrl' || modifier === 'control' || modifier === '⌃') {
      ctrl = true
    } else if (modifier === 'alt' || modifier === 'option' || modifier === '⌥') {
      alt = true
    } else if (modifier === 'shift' || modifier === '⇧') {
      shift = true
    } else if (modifier === 'cmd' || modifier === 'command' || modifier === 'meta' || modifier === '⌘') {
      cmd = true
    } else {
      return null
    }
  }
  return {
    ctrl,
    alt,
    shift,
    cmd,
    token,
    canonical: buildCanonical(ctrl, alt, shift, cmd, token)
  }
}

export function normalizeKeyString(raw: string): string | null {
  const parsed = parseKeyString(raw)
  if (!parsed) {
    return null
  }
  return parsed.canonical
}

export function isValidKeyString(raw: string, platform: PolaPlatform = 'darwin'): boolean {
  const parsed = parseKeyString(raw)
  if (!parsed) {
    return false
  }
  const hasModifier = parsed.ctrl || parsed.alt || parsed.shift || parsed.cmd
  if (!hasModifier && !/^F([1-9]|1[0-9]|20)$/.test(parsed.token)) {
    return false
  }
  if (keybindingsProfileFor(platform).reservedKeys.includes(parsed.canonical)) {
    return false
  }
  return true
}

function tokenFromCode(code: string): string | null {
  const letter = /^Key([A-Z])$/.exec(code)
  if (letter) {
    return letter[1]
  }
  const digit = /^Digit([0-9])$/.exec(code)
  if (digit) {
    return digit[1]
  }
  const numpad = /^Numpad([0-9])$/.exec(code)
  if (numpad) {
    return numpad[1]
  }
  const fMatch = /^F([1-9]|1[0-9]|20)$/.exec(code)
  if (fMatch) {
    return `F${fMatch[1]}`
  }
  const mapped = CODE_TOKENS[code]
  if (mapped) {
    return mapped
  }
  return null
}

export function isAltGrInput(input: KeyInput, platform: PolaPlatform = 'darwin'): boolean {
  if (input.altGraph) {
    return true
  }
  if (platform !== 'win32') {
    return false
  }
  if (!input.control || !input.alt || input.meta) {
    return false
  }
  const key = input.key || ''
  if (key.length === 1 && key.charCodeAt(0) > 0x7f) {
    return true
  }
  return false
}

export function normalizeInput(input: KeyInput, platform: PolaPlatform = 'darwin'): string | null {
  if (!input) {
    return null
  }
  if (isAltGrInput(input, platform)) {
    return null
  }
  const code = input.code || ''
  const key = input.key || ''
  let token: string | null = null
  if (/^Key[A-Z]$/.test(code) || /^Digit[0-9]$/.test(code) || /^Numpad[0-9]$/.test(code) || /^F([1-9]|1[0-9]|20)$/.test(code)) {
    token = tokenFromCode(code)
  } else if (CODE_TOKENS[code]) {
    if (/^[!-~]$/.test(key) && !/^Key|^Digit/.test(code)) {
      token = key
    } else {
      token = CODE_TOKENS[code]
    }
  } else if (/^[!-~]$/.test(key)) {
    const upper = key.toUpperCase()
    token = upper
  } else {
    token = tokenFromCode(code)
  }
  if (!token) {
    return null
  }
  const canonicalToken = canonicalizeToken(token)
  if (!canonicalToken) {
    return null
  }
  const isModifierOnly = ['Meta', 'Shift', 'Alt', 'Control', 'AltGraph', 'CapsLock', 'OS'].includes(key)
  if (isModifierOnly) {
    return null
  }
  return buildCanonical(input.control, input.alt, input.shift, input.meta, canonicalToken)
}

const DISPLAY_SYMBOLS: Record<string, string> = {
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

const TEXT_DISPLAY_TOKENS: Record<string, string> = {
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

function displayMacKey(parsed: ParsedKey): string {
  let text = ''
  if (parsed.ctrl) {
    text += '⌃'
  }
  if (parsed.alt) {
    text += '⌥'
  }
  if (parsed.shift) {
    text += '⇧'
  }
  if (parsed.cmd) {
    text += '⌘'
  }
  text += DISPLAY_SYMBOLS[parsed.token] ?? parsed.token
  return text
}

function displayTextKey(parsed: ParsedKey): string {
  const parts: string[] = []
  if (parsed.ctrl) {
    parts.push('Ctrl')
  }
  if (parsed.alt) {
    parts.push('Alt')
  }
  if (parsed.shift) {
    parts.push('Shift')
  }
  if (parsed.cmd) {
    parts.push('Cmd')
  }
  let token = parsed.token
  if (TEXT_DISPLAY_TOKENS[token]) {
    token = TEXT_DISPLAY_TOKENS[token]
  }
  parts.push(token)
  return parts.join('+')
}

export function displayKey(raw: string, platform: PolaPlatform = 'darwin'): string {
  const parsed = parseKeyString(raw)
  if (!parsed) {
    return raw
  }
  const profile = keybindingsProfileFor(platform)
  if (profile.displayStyle === 'mac-symbols') {
    return displayMacKey(parsed)
  }
  return displayTextKey(parsed)
}

export function displayKeys(keys: string[], platform: PolaPlatform = 'darwin'): string {
  return keys.map((key) => displayKey(key, platform)).join('  ')
}

export function toElectronAccelerator(raw: string, platform: PolaPlatform = 'darwin'): string | null {
  const parsed = parseKeyString(raw)
  if (!parsed) {
    return null
  }
  const profile = keybindingsProfileFor(platform)
  const modifiers: string[] = []
  if (parsed.cmd) {
    modifiers.push(profile.cmdAccelerator)
  }
  if (parsed.ctrl && !modifiers.includes('Control')) {
    modifiers.push('Control')
  }
  if (parsed.alt) {
    modifiers.push('Alt')
  }
  if (parsed.shift) {
    modifiers.push('Shift')
  }
  const namedTokens: Record<string, string> = {
    Left: 'Left',
    Right: 'Right',
    Up: 'Up',
    Down: 'Down',
    Space: 'Space',
    Tab: 'Tab',
    Enter: 'Return',
    Escape: 'Escape',
    Backspace: 'Backspace',
    Delete: 'Delete',
    Home: 'Home',
    End: 'End',
    PageUp: 'PageUp',
    PageDown: 'PageDown'
  }
  let token = parsed.token
  if (namedTokens[token]) {
    token = namedTokens[token]
  } else if (/^F([1-9]|1[0-9]|20)$/.test(token)) {
    token = token
  } else if (/^[A-Z0-9]$/.test(token)) {
    token = token
  } else {
    return null
  }
  return [...modifiers, token].join('+')
}
