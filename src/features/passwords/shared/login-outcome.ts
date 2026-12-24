import { sameSiteUrls } from './match'
import type { PasswordPageInfo } from './types'

export type LoginOutcome = 'success' | 'discard' | 'wait' | 'confirm'

export interface LoginCheck {
  attemptUrl: string
  info: PasswordPageInfo
  weak: boolean
  waited: boolean
  fullLoad: boolean
  confirmed: boolean
}

export function pathKey(url: string): string {
  try {
    const parsed = new URL(url)
    return `${parsed.origin}${parsed.pathname}`
  } catch {
    return ''
  }
}

export function loginOutcome(check: LoginCheck): LoginOutcome {
  const { attemptUrl, info, weak } = check
  if (!sameSiteUrls(attemptUrl, info.url)) {
    if (weak) {
      return 'discard'
    }
    return 'success'
  }
  if (info.hasPasswordField) {
    if (check.fullLoad) {
      return 'discard'
    }
    return 'wait'
  }
  const samePath = pathKey(attemptUrl) === pathKey(info.url)
  if (info.hasUsernameField && (weak || (samePath && check.waited))) {
    return 'discard'
  }
  if (!samePath || check.fullLoad) {
    return 'success'
  }
  if (weak && !info.requested) {
    return 'wait'
  }
  if (!check.confirmed) {
    return 'confirm'
  }
  return 'success'
}
