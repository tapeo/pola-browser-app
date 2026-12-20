import { resolvePlatform, type PolaPlatform } from '@/shared/common/platform'
import type { SystemColorName } from './system-color'
import { darwinAppearanceDriver } from './platform.darwin'
import { win32AppearanceDriver } from './platform.win32'

export interface AppearanceDriver {
  systemColor(name: SystemColorName, fallback: string): string
  accentColor(): string | null
  subscribeColorChanges(onChange: () => void): () => void
}

const DRIVERS: Record<PolaPlatform, AppearanceDriver> = {
  darwin: darwinAppearanceDriver,
  win32: win32AppearanceDriver,
  linux: win32AppearanceDriver
}

export function appearanceDriverFor(platform: PolaPlatform): AppearanceDriver {
  return DRIVERS[platform]
}

export const appearanceDriver = appearanceDriverFor(resolvePlatform(process.platform))
