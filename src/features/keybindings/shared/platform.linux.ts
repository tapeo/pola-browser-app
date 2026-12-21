import type { KeybindingsProfile } from './platform'
import { win32KeybindingsProfile } from './platform.win32'

export const linuxKeybindingsProfile: KeybindingsProfile = {
  ...win32KeybindingsProfile,
  reservedKeys: [...win32KeybindingsProfile.reservedKeys],
  defaultKeyOverrides: { ...win32KeybindingsProfile.defaultKeyOverrides }
}
