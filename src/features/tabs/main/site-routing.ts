import { isPrivateProfileId } from '@/shared/common/profiles'
import { siteKey } from '@/shared/common/url'

export const SITE_ROUTE_LIMIT = 2
export const SITE_ROUTE_WINDOW_MS = 10_000

export interface SiteRouteInput {
  tabId: string
  url: string
  currentUrl: string
  profileId: string
  ruleProfileId: string | null
}

interface RouteChain {
  hops: number
  startedAt: number
}

export interface SentRoute {
  url: string
  at: number
  toTabId: string | null
}

export class SiteRouting {
  private exemptions = new Map<string, Set<string>>()
  private chains = new Map<string, RouteChain>()
  private heldTabs = new Set<string>()
  private sentRoutes = new Map<string, SentRoute>()
  private now: () => number

  constructor(now: () => number = Date.now) {
    this.now = now
  }

  target(input: SiteRouteInput): string | null {
    const { tabId, url, currentUrl, profileId, ruleProfileId } = input
    if (isPrivateProfileId(profileId) || !ruleProfileId || ruleProfileId === profileId) {
      return null
    }
    const host = siteKey(url)
    if (siteKey(currentUrl) === host || this.exemptions.get(tabId)?.has(host)) {
      return null
    }
    if (this.heldTabs.has(tabId)) {
      this.exempt(tabId, url, profileId, ruleProfileId)
      return null
    }
    if (this.hops(tabId) >= SITE_ROUTE_LIMIT) {
      return null
    }
    return ruleProfileId
  }

  exempt(tabId: string, url: string, profileId: string, ruleProfileId: string | null): void {
    if (!ruleProfileId || ruleProfileId === profileId) {
      return
    }
    const hosts = this.exemptions.get(tabId) ?? new Set<string>()
    hosts.add(siteKey(url))
    this.exemptions.set(tabId, hosts)
  }

  inherit(fromTabId: string, toTabId: string): void {
    const inherited = this.exemptions.get(fromTabId)
    if (!inherited) {
      return
    }
    this.exemptions.set(toTabId, new Set([...(this.exemptions.get(toTabId) ?? []), ...inherited]))
  }

  send(fromTabId: string, url: string): void {
    this.sentRoutes.set(fromTabId, { url, at: this.now(), toTabId: null })
  }

  repeated(fromTabId: string, url: string): SentRoute | null {
    const sent = this.sentRoutes.get(fromTabId)
    if (!sent || sent.url !== url || this.now() - sent.at > SITE_ROUTE_WINDOW_MS) {
      return null
    }
    sent.at = this.now()
    return sent
  }

  clearExemptions(tabId: string): void {
    this.exemptions.delete(tabId)
  }

  hold(tabId: string): void {
    this.heldTabs.add(tabId)
  }

  release(tabId: string): void {
    this.heldTabs.delete(tabId)
  }

  advance(fromTabId: string, toTabId: string): void {
    const sent = this.sentRoutes.get(fromTabId)
    if (sent) {
      sent.toTabId = toTabId
    }
    const chain = this.activeChain(fromTabId)
    if (!chain) {
      this.chains.set(toTabId, { hops: 1, startedAt: this.now() })
      return
    }
    this.chains.set(toTabId, { hops: chain.hops + 1, startedAt: chain.startedAt })
  }

  forget(tabId: string): void {
    this.exemptions.delete(tabId)
    this.chains.delete(tabId)
    this.heldTabs.delete(tabId)
    this.sentRoutes.delete(tabId)
  }

  private activeChain(tabId: string): RouteChain | null {
    const chain = this.chains.get(tabId)
    if (!chain || this.now() - chain.startedAt > SITE_ROUTE_WINDOW_MS) {
      return null
    }
    return chain
  }

  private hops(tabId: string): number {
    return this.activeChain(tabId)?.hops ?? 0
  }
}
