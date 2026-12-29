export type PageCoverKind = 'error' | 'interrupted' | 'crashed'

export interface PageCoverState {
  kind: PageCoverKind
  titleKey: string
  titleParams?: Record<string, string>
  detail: string
  actionKey: string
}

export interface PageCoverInput {
  crashed: boolean
  interrupted: boolean
  error: { code: number; description: string; url: string } | null
  site: string
}

function certificateError(code: number): boolean {
  return code <= -200 && code >= -299
}

function errorReasonKey(code: number, site: string): { titleKey: string; titleParams?: Record<string, string> } {
  if (certificateError(code)) {
    return { titleKey: 'The site has a certificate problem' }
  }
  if (code === -105) {
    if (site) {
      return { titleKey: 'Could not find {site}', titleParams: { site } }
    }
    return { titleKey: 'Could not find the site' }
  }
  if (code === -106) {
    return { titleKey: 'No internet connection' }
  }
  if (code === -102 || code === -100 || code === -101) {
    return { titleKey: 'The site refused the connection' }
  }
  if (code === -7 || code === -118 || code === -324) {
    return { titleKey: 'The site took too long to respond' }
  }
  if (code === -6) {
    return { titleKey: 'The file could not be found' }
  }
  return { titleKey: 'This page could not load' }
}

export function pageCoverFor(input: PageCoverInput): PageCoverState | null {
  if (input.crashed) {
    return {
      kind: 'crashed',
      titleKey: 'This tab crashed',
      detail: '',
      actionKey: 'Reload'
    }
  }
  if (input.error) {
    const reason = errorReasonKey(input.error.code, input.site)
    let detail = ''
    if (input.error.description) {
      detail = input.error.description
      if (input.error.code !== 0) {
        detail = `${input.error.description} (${input.error.code})`
      }
    } else if (input.error.code !== 0) {
      detail = `${input.error.code}`
    }
    return {
      kind: 'error',
      titleKey: reason.titleKey,
      titleParams: reason.titleParams,
      detail,
      actionKey: 'Try again'
    }
  }
  if (input.interrupted) {
    return {
      kind: 'interrupted',
      titleKey: 'Page not loaded',
      detail: '',
      actionKey: 'Reload'
    }
  }
  return null
}
