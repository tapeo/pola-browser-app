import type { PolaPlatform } from '@/shared/common/platform'
import { darwinKeybindingsProfile } from './platform.darwin'
import { linuxKeybindingsProfile } from './platform.linux'
import { win32KeybindingsProfile } from './platform.win32'

export type DefaultKeySpec = string | string[] | null | undefined

export interface KeybindingsProfile {
  reservedKeys: string[]
  displayStyle: 'mac-symbols' | 'text'
  cmdAccelerator: 'Command' | 'Control'
  closeWindowKey: string
  defaultKeyOverrides: Record<string, string | string[] | null>
  remapCmdToCtrl: boolean
}

const PROFILES: Record<PolaPlatform, KeybindingsProfile> = {
  darwin: darwinKeybindingsProfile,
  win32: win32KeybindingsProfile,
  linux: linuxKeybindingsProfile
}

export function keybindingsProfileFor(platform: PolaPlatform): KeybindingsProfile {
  return PROFILES[platform]
}

function toKeyArray(spec: DefaultKeySpec): string[] {
  if (typeof spec === 'string') {
    return [spec]
  }
  if (Array.isArray(spec)) {
    return [...spec]
  }
  return []
}

function remapCmdKeyToCtrl(raw: string): string {
  const parts = raw.split('+').map((part) => part.trim())
  const remapped: string[] = []
  for (const part of parts) {
    const lower = part.toLowerCase()
    if (lower === 'cmd' || lower === 'command' || lower === 'meta') {
      if (!remapped.some((item) => item.toLowerCase() === 'ctrl' || item.toLowerCase() === 'control')) {
        remapped.push('Ctrl')
      }
      continue
    }
    remapped.push(part)
  }
  return remapped.join('+')
}

export function resolveDefaultKeys(
  commandId: string,
  registered: DefaultKeySpec,
  platform: PolaPlatform = 'darwin'
): string[] {
  const profile = keybindingsProfileFor(platform)
  if (Object.prototype.hasOwnProperty.call(profile.defaultKeyOverrides, commandId)) {
    return toKeyArray(profile.defaultKeyOverrides[commandId])
  }
  const base = toKeyArray(registered)
  if (!profile.remapCmdToCtrl) {
    return base
  }
  return base.map(remapCmdKeyToCtrl)
}
