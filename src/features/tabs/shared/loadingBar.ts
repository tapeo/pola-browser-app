export const LOADING_BAR_DELAY_MS = 150
export const LOADING_BAR_PULSE_MS = 1600
export const LOADING_BAR_GROW_AT_MS = 3000
export const LOADING_BAR_GROW_MS = 350
export const LOADING_BAR_SEGMENT_MS = 1120
export const LOADING_BAR_FINISH_MS = 300
export const LOADING_BAR_TRACK_START_MS = LOADING_BAR_GROW_AT_MS + LOADING_BAR_GROW_MS
export const LOADING_BAR_WINDOW_NAME = 'pola-loading-bar'
export const LOADING_BAR_WINDOW_WIDTH = 136
export const LOADING_BAR_WINDOW_HEIGHT = 10
export const LOADING_BAR_TOP_OFFSET = 4

export type LoadingBarPhase = 'hidden' | 'pulse' | 'grow' | 'track' | 'finish'

export function loadingBarPhase(elapsedMs: number): LoadingBarPhase {
  if (elapsedMs < LOADING_BAR_DELAY_MS) {
    return 'hidden'
  }
  if (elapsedMs < LOADING_BAR_GROW_AT_MS) {
    return 'pulse'
  }
  if (elapsedMs < LOADING_BAR_TRACK_START_MS) {
    return 'grow'
  }
  return 'track'
}

export function loadingBarFinishVisible(elapsedSinceEndMs: number): boolean {
  return elapsedSinceEndMs >= 0 && elapsedSinceEndMs < LOADING_BAR_FINISH_MS
}
