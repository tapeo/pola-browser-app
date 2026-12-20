export const FEATURED_THEME_IDS = [
  'haze',
  'dusk',
  'fjord',
  'gallery',
  'paper',
  'terminal-paper',
  'high-contrast'
] as const

export const MORE_THEME_IDS = ['graphite', 'plum', 'dossier', 'blueprint', 'risograph'] as const

export type FeaturedThemeId = (typeof FEATURED_THEME_IDS)[number]
export type MoreThemeId = (typeof MORE_THEME_IDS)[number]
export type CatalogThemeId = FeaturedThemeId | MoreThemeId

export function isFeaturedBuiltin(id: string): boolean {
  return (FEATURED_THEME_IDS as readonly string[]).includes(id)
}

export function isMoreBuiltin(id: string): boolean {
  return (MORE_THEME_IDS as readonly string[]).includes(id)
}

export function isCatalogBuiltin(id: string): boolean {
  return isFeaturedBuiltin(id) || isMoreBuiltin(id)
}
