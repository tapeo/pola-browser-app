import type { PolaPlatform } from '@/shared/common/platform'
import { darwinKeybindingsProfile } from './platform.darwin'
import { win32KeybindingsProfile } from './platform.win32'

export interface KeybindingsProfile {
  reservedKeys: string[]
  displayStyle: 'mac-symbols' | 'text'
  cmdAccelerator: 'Command' | 'Control'
  closeWindowKey: string
}

const PROFILES: Record<PolaPlatform, KeybindingsProfile> = {
  darwin: darwinKeybindingsProfile,
  win32: win32KeybindingsProfile,
  linux: win32KeybindingsProfile
}

export function keybindingsProfileFor(platform: PolaPlatform): KeybindingsProfile {
  return PROFILES[platform]
}
