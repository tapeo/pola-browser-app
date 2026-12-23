import type { SiteSettingSectionView, SiteSettingValue } from '@/shared/common/types'

export interface SiteSettingsTarget {
  tabId: string
  url: string
  origin: string
  host: string
  profileId: string
  privateProfile: boolean
}

export interface SiteSettingsProvider {
  section(target: SiteSettingsTarget): SiteSettingSectionView | null
  change?(target: SiteSettingsTarget, optionId: string, value: SiteSettingValue): boolean
  run?(target: SiteSettingsTarget, optionId: string): Promise<boolean>
}

export class SiteSettingsRegistry {
  private providers = new Map<string, SiteSettingsProvider>()

  register(id: string, provider: SiteSettingsProvider): void {
    if (this.providers.has(id)) {
      throw new Error(`Site settings provider already registered: ${id}`)
    }
    this.providers.set(id, provider)
  }

  has(id: string): boolean {
    return this.providers.has(id)
  }

  sections(target: SiteSettingsTarget): SiteSettingSectionView[] {
    const result: SiteSettingSectionView[] = []
    for (const provider of this.providers.values()) {
      const section = provider.section(target)
      if (section) {
        result.push(section)
      }
    }
    return result
  }

  change(target: SiteSettingsTarget, sectionId: string, optionId: string, value: SiteSettingValue): boolean {
    const provider = this.providers.get(sectionId)
    if (!provider || !provider.change) {
      return false
    }
    return provider.change(target, optionId, value)
  }

  async run(target: SiteSettingsTarget, sectionId: string, optionId: string): Promise<boolean> {
    const provider = this.providers.get(sectionId)
    if (!provider || !provider.run) {
      return false
    }
    return provider.run(target, optionId)
  }
}
