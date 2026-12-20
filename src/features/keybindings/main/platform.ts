import { resolvePlatform } from '@/shared/common/platform'
import { keybindingsProfileFor } from '@/features/keybindings/shared/platform'

export const keybindingsPlatform = resolvePlatform(process.platform)
export const keybindingsProfile = keybindingsProfileFor(keybindingsPlatform)
