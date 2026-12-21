export type FaviconTarget = 'skip' | 'base' | 'live'

export interface FaviconDecisionInput {
  favicon: string
  displayed: string
  withinBaseWindow: boolean
}

export function faviconTarget(input: FaviconDecisionInput): FaviconTarget {
  if (input.favicon === input.displayed) {
    return 'skip'
  }
  if (input.withinBaseWindow) {
    return 'base'
  }
  return 'live'
}
