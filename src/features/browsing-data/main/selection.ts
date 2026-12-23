import { registrableSite } from '@/shared/common/site'

export interface TabCandidate {
  tabId: string
  profileId: string
  url: string
  loaded: boolean
  visible: boolean
}

export interface ClearScope {
  profileId: string
  origin: string | null
  site: string | null
}

export interface AffectedTabs {
  unload: string[]
  reload: string[]
}

function isAffected(tab: TabCandidate, scope: ClearScope): boolean {
  if (!tab.loaded || tab.profileId !== scope.profileId) {
    return false
  }
  return scope.site === null || registrableSite(tab.url) === scope.site
}

export function affectedTabs(candidates: TabCandidate[], scope: ClearScope): AffectedTabs {
  const affected = candidates.filter((tab) => isAffected(tab, scope))
  return {
    unload: affected.filter((tab) => !tab.visible).map((tab) => tab.tabId),
    reload: affected.filter((tab) => tab.visible).map((tab) => tab.tabId)
  }
}
