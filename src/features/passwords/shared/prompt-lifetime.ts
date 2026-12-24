import { hostnameOfUrl, sameSiteUrls } from './match'

export const PROMPT_SETTLE_MS = 10000

export type PromptNavigation = 'keep' | 'move' | 'close'

export interface PromptPlace {
  loginUrl: string
  landingUrl: string
  shownAt: number
}

export function promptNavigation(prompt: PromptPlace, nextUrl: string, now: number): PromptNavigation {
  if (!hostnameOfUrl(nextUrl)) {
    return 'keep'
  }
  if (sameSiteUrls(prompt.loginUrl, nextUrl) || sameSiteUrls(prompt.landingUrl, nextUrl)) {
    return 'keep'
  }
  if (now - prompt.shownAt < PROMPT_SETTLE_MS) {
    return 'move'
  }
  return 'close'
}
