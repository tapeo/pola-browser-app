import { useCallback, useEffect, useState } from 'react'
import type { MemorySnapshot } from '@/shared/common/types'
import { invokeOrThrow } from '@/shared/renderer/pola'

export const EMPTY_REFRESH_MS = 6000
export const MEMORY_SECTION_REFRESH_MS = 2500

export interface MemorySnapshotOptions {
  enabled: boolean
  includeTabs: boolean
  intervalMs: number
}

export interface MemorySnapshotState {
  snapshot: MemorySnapshot | null
  refresh: () => void
}

export function useMemorySnapshot(options: MemorySnapshotOptions): MemorySnapshotState {
  const [snapshot, setSnapshot] = useState<MemorySnapshot | null>(null)
  const [refreshToken, setRefreshToken] = useState(0)
  const enabled = options.enabled
  const includeTabs = options.includeTabs
  const intervalMs = options.intervalMs

  useEffect(() => {
    if (!enabled) {
      return
    }
    let cancelled = false
    const load = async () => {
      if (document.visibilityState !== 'visible') {
        return
      }
      try {
        const next = (await invokeOrThrow('memory.snapshot', { includeTabs })) as MemorySnapshot
        if (!cancelled) {
          setSnapshot(next)
        }
      } catch {
      }
    }
    void load()
    const timer = window.setInterval(() => {
      void load()
    }, intervalMs)
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void load()
      }
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibilityChange)
    }
  }, [enabled, includeTabs, intervalMs, refreshToken])

  const refresh = useCallback(() => {
    setRefreshToken((token) => token + 1)
  }, [])

  return { snapshot, refresh }
}
