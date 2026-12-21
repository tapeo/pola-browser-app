import {
  platformCapabilities,
  platformCopy,
  resolvePlatform,
  type PlatformCapabilities,
  type PlatformCopy,
  type PolaPlatform
} from '@/shared/common/platform'
import { commandShortcut, withShortcutTitle } from '@/shared/common/shortcuts'
import { currentLocale } from './i18n'
import type { ViewState } from '@/shared/common/types'

export { withShortcutTitle }

export function currentRendererPlatform(): PolaPlatform {
  return resolvePlatform(window.pola.platform)
}

export function currentPlatformCopy(): PlatformCopy {
  return platformCopy(currentRendererPlatform(), currentLocale())
}

export function currentPlatformCapabilities(): PlatformCapabilities {
  return platformCapabilities(currentRendererPlatform())
}

export function shortcutForCommand(view: Pick<ViewState, 'keybindings'>, commandId: string): string | null {
  return commandShortcut(view.keybindings, commandId, currentRendererPlatform())
}

export function applyPlatformAttribute(root: HTMLElement = document.documentElement): PolaPlatform {
  const platform = currentRendererPlatform()
  root.dataset.platform = platform
  return platform
}
