import type { ViewState } from '@/shared/common/types'

export type ViewStateDeps = {
  isLive: (windowId: number) => boolean
  dataWindow: (windowId: number) => number | null
  runInWindow: <T>(windowId: number, fn: () => T) => T
  build: () => ViewState
}

export function buildViewStateForWindow(windowId: number, deps: ViewStateDeps): ViewState | null {
  if (!deps.isLive(windowId)) {
    return null
  }
  const dataWindowId = deps.dataWindow(windowId)
  if (dataWindowId === null) {
    return deps.build()
  }
  return deps.runInWindow(dataWindowId, deps.build)
}
