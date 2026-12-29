import {
  LOADING_BAR_DELAY_MS,
  LOADING_BAR_FINISH_MS,
  loadingBarFinishVisible,
  loadingBarPhase
} from '../shared/loadingBar'
import type { LoadingBarPhase } from '../shared/loadingBar'

export type PageLoadStatus = 'idle' | 'pending' | 'loading' | 'done' | 'interrupted' | 'error' | 'crashed'

export interface PageLoadState {
  status: PageLoadStatus
  startedAt: number
  endedAt: number | null
  url: string
  committed: boolean
  hasPage: boolean
  errorCode: number | null
  errorDescription: string
}

export function createPageLoadState(): PageLoadState {
  return {
    status: 'idle',
    startedAt: 0,
    endedAt: null,
    url: '',
    committed: false,
    hasPage: false,
    errorCode: null,
    errorDescription: ''
  }
}

export function isBlankUrl(url: string): boolean {
  return url === '' || url === 'about:blank'
}

export function startPageLoad(current: PageLoadState, url: string, now: number): PageLoadState {
  return {
    status: 'pending',
    startedAt: now,
    endedAt: null,
    url,
    committed: false,
    hasPage: current.hasPage,
    errorCode: null,
    errorDescription: ''
  }
}

export function commitPageLoad(current: PageLoadState, url: string, now: number): PageLoadState {
  let startedAt = current.startedAt
  if (current.status === 'idle' || current.status === 'done' || startedAt === 0) {
    startedAt = now
  }
  return {
    ...current,
    status: 'loading',
    startedAt,
    endedAt: null,
    url,
    committed: true,
    hasPage: true,
    errorCode: null,
    errorDescription: ''
  }
}

export function finishPageLoad(current: PageLoadState, now: number): PageLoadState {
  if (current.status === 'done' || current.status === 'interrupted' || current.status === 'error' || current.status === 'crashed') {
    return current
  }
  if (current.status === 'pending') {
    if (current.hasPage) {
      return {
        ...current,
        status: 'done',
        endedAt: now,
        committed: false
      }
    }
    if (isBlankUrl(current.url)) {
      return {
        ...current,
        status: 'done',
        endedAt: now,
        committed: false,
        hasPage: false
      }
    }
    return {
      ...current,
      status: 'interrupted',
      endedAt: now,
      committed: false,
      hasPage: false
    }
  }
  if (current.status === 'loading') {
    return {
      ...current,
      status: 'done',
      endedAt: now
    }
  }
  if (current.status === 'idle') {
    return current
  }
  return current
}

export function failPageLoad(current: PageLoadState, code: number, description: string, now: number): PageLoadState {
  return {
    ...current,
    status: 'error',
    endedAt: now,
    committed: false,
    hasPage: false,
    errorCode: code,
    errorDescription: description
  }
}

export function crashPageLoad(current: PageLoadState, now: number): PageLoadState {
  return {
    ...current,
    status: 'crashed',
    endedAt: now,
    committed: false,
    hasPage: false
  }
}

export function pageViewVisible(state: PageLoadState): boolean {
  if (state.status === 'error' || state.status === 'crashed' || state.status === 'interrupted') {
    return false
  }
  return state.hasPage
}

export function pageNavigating(state: PageLoadState): boolean {
  if (state.status === 'pending' || state.status === 'loading') {
    return !isBlankUrl(state.url)
  }
  return false
}

export interface LoadingBarVisual {
  phase: LoadingBarPhase
  elapsed: number
}

export function loadingBarVisualFor(
  state: PageLoadState,
  now: number,
  barShown: boolean
): LoadingBarVisual | null {
  if (pageNavigating(state)) {
    const elapsed = now - state.startedAt
    if (elapsed < LOADING_BAR_DELAY_MS) {
      return null
    }
    const phase = loadingBarPhase(elapsed)
    if (phase === 'hidden') {
      return null
    }
    return { phase, elapsed }
  }
  if (barShown && state.endedAt !== null) {
    const elapsed = now - state.endedAt
    if (loadingBarFinishVisible(elapsed)) {
      return { phase: 'finish', elapsed }
    }
  }
  return null
}

export function loadingBarShownFor(state: PageLoadState, now: number): boolean {
  if (!pageNavigating(state)) {
    return false
  }
  return now - state.startedAt >= LOADING_BAR_DELAY_MS
}

export function loadingBarNeedsFinish(state: PageLoadState, now: number, barShown: boolean): boolean {
  if (!barShown || state.endedAt === null) {
    return false
  }
  return now - state.endedAt < LOADING_BAR_FINISH_MS
}
