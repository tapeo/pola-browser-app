import { resolvePlatform, type PolaPlatform } from '@/shared/common/platform'

export function currentRendererPlatform(): PolaPlatform {
  return resolvePlatform(window.pola.platform)
}

export function applyPlatformAttribute(root: HTMLElement = document.documentElement): PolaPlatform {
  const platform = currentRendererPlatform()
  root.dataset.platform = platform
  return platform
}
