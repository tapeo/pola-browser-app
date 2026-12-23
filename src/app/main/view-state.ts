import type { ViewState } from '@/shared/common/types'

export type ViewStateDeps = {
  // Whether the window is still open. A closed window gets no state.
  isLive: (windowId: number) => boolean
  // Runs the build with the window context set, so providers resolve that window's state.
  runInWindow: <T>(windowId: number, fn: () => T) => T
  build: () => ViewState
}

// Builds the view state for one window. Windows without a tab manager (Settings and other
// auxiliary windows) get the global state; tab-specific providers handle their absence themselves.
// Returns null only when the window is gone, and never substitutes another window's state.
export function buildViewStateForWindow(windowId: number, deps: ViewStateDeps): ViewState | null {
  if (!deps.isLive(windowId)) {
    return null
  }
  return deps.runInWindow(windowId, deps.build)
}
