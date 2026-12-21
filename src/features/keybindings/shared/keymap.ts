import type { KeybindingError } from '@/shared/common/types'
import { translate, type Locale } from '@/shared/common/i18n'
import type { PolaPlatform } from '@/shared/common/platform'
import { isValidKeyString, normalizeKeyString } from '@/features/keybindings/shared/keys'

export type OverrideValue = string | string[] | null
export type Overrides = Record<string, OverrideValue>

export interface KeymapCommandInput {
  id: string
  title: string
  category: string
  defaultKeys: string[]
  scope: 'browser' | 'any'
  order: number
}

export interface EffectiveCommand {
  id: string
  title: string
  category: string
  keys: string[]
  defaultKeys: string[]
  overridden: boolean
  disabled: boolean
  conflicts: string[]
  scope: 'browser' | 'any'
}

export interface EffectiveKeymap {
  commands: EffectiveCommand[]
  keyToCommand: Record<string, string>
  errors: KeybindingError[]
}

export interface ParseOverridesResult {
  overrides: Overrides
  errors: KeybindingError[]
}

function normalizeKeyList(value: string | string[], platform: PolaPlatform): string[] | null {
  const list = Array.isArray(value) ? value : [value]
  const result: string[] = []
  for (const item of list) {
    if (typeof item !== 'string') {
      return null
    }
    const normalized = normalizeKeyString(item)
    if (!normalized || !isValidKeyString(normalized, platform)) {
      return null
    }
    if (!result.includes(normalized)) {
      result.push(normalized)
    }
  }
  return result
}

export function parseOverridesFile(raw: unknown, platform: PolaPlatform = 'darwin', locale: Locale = 'en'): ParseOverridesResult {
  const errors: KeybindingError[] = []
  const overrides: Overrides = {}
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    errors.push({ commandId: null, key: null, message: translate(locale, 'The file must contain a JSON object') })
    return { overrides, errors }
  }
  for (const [commandId, value] of Object.entries(raw as Record<string, unknown>)) {
    if (value === null) {
      overrides[commandId] = null
      continue
    }
    if (typeof value !== 'string' && !Array.isArray(value)) {
      errors.push({ commandId, key: null, message: translate(locale, 'Invalid value: use a string, an array or null') })
      continue
    }
    const normalized = normalizeKeyList(value as string | string[], platform)
    if (!normalized) {
      errors.push({ commandId, key: null, message: translate(locale, 'Invalid key') })
      continue
    }
    overrides[commandId] = normalized
  }
  return { overrides, errors }
}

export function computeKeymap(inputs: KeymapCommandInput[], rawOverrides: Overrides, platform: PolaPlatform = 'darwin', locale: Locale = 'en'): EffectiveKeymap {
  const errors: KeybindingError[] = []
  const knownIds = new Set(inputs.map((input) => input.id))
  const commands = new Map<string, EffectiveCommand>()

  for (const input of inputs) {
    const defaults: string[] = []
    for (const rawKey of input.defaultKeys) {
      const normalized = normalizeKeyString(rawKey)
      if (normalized && isValidKeyString(normalized, platform) && !defaults.includes(normalized)) {
        defaults.push(normalized)
      }
    }
    commands.set(input.id, {
      id: input.id,
      title: input.title,
      category: input.category,
      keys: [...defaults],
      defaultKeys: defaults,
      overridden: false,
      disabled: false,
      conflicts: [],
      scope: input.scope
    })
  }

  const validOverrides: Record<string, string[] | null> = {}
  for (const [commandId, value] of Object.entries(rawOverrides)) {
    if (!knownIds.has(commandId)) {
      errors.push({ commandId, key: null, message: translate(locale, 'Unknown command') })
      continue
    }
    if (value === null) {
      validOverrides[commandId] = null
      continue
    }
    const normalized = normalizeKeyList(value, platform)
    if (!normalized) {
      errors.push({ commandId, key: null, message: translate(locale, 'Invalid key') })
      continue
    }
    validOverrides[commandId] = normalized
  }

  const overrideIds = Object.keys(validOverrides).sort()

  for (const commandId of overrideIds) {
    const command = commands.get(commandId)
    if (!command) {
      continue
    }
    const value = validOverrides[commandId]
    command.overridden = true
    if (value === null) {
      command.disabled = true
      command.keys = []
      continue
    }
    command.disabled = false
    command.keys = [...value]
  }

  const keyToCommand: Record<string, string> = {}

  for (const commandId of overrideIds) {
    const command = commands.get(commandId)
    if (!command || command.disabled) {
      continue
    }
    const kept: string[] = []
    for (const key of command.keys) {
      const owner = keyToCommand[key]
      if (owner && owner !== commandId) {
        command.conflicts.push(key)
        errors.push({
          commandId,
          key,
          message: translate(locale, '{key} is already used by "{name}"', { key, name: commands.get(owner)?.title ?? owner })
        })
        continue
      }
      keyToCommand[key] = commandId
      kept.push(key)
    }
    command.keys = kept
  }

  const ordered = [...commands.values()].sort((a, b) => {
    const inputA = inputs.find((item) => item.id === a.id)
    const inputB = inputs.find((item) => item.id === b.id)
    return (inputA?.order ?? 0) - (inputB?.order ?? 0)
  })

  for (const command of ordered) {
    if (command.overridden) {
      continue
    }
    const kept: string[] = []
    for (const key of command.keys) {
      const owner = keyToCommand[key]
      if (owner && owner !== command.id) {
        command.conflicts.push(key)
        continue
      }
      keyToCommand[key] = command.id
      kept.push(key)
    }
    command.keys = kept
  }

  return {
    commands: ordered,
    keyToCommand,
    errors
  }
}
