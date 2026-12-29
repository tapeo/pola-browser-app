import { useEffect, useState } from 'react'
import { invoke } from '@/shared/renderer/pola'
import { prefersReducedMotion } from '@/shared/renderer/ui/motion'

const IDLE_BUDGET_MS = 1000

export function useLaunchGlow(eligible = true): { playing: boolean; finish: () => void } {
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    let mounted = true
    let idle = 0
    const claim = (deadline: IdleDeadline) => {
      const ready = eligible && !deadline.didTimeout && !prefersReducedMotion()
      void invoke('shell.claimLaunchGlow', { ready }).then((response) => {
        if (mounted && response.ok && response.result === true) {
          setPlaying(true)
        }
      })
    }
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        idle = requestIdleCallback(claim, { timeout: IDLE_BUDGET_MS })
      })
    })
    return () => {
      mounted = false
      cancelAnimationFrame(frame)
      cancelIdleCallback(idle)
    }
  }, [eligible])

  return { playing, finish: () => setPlaying(false) }
}
