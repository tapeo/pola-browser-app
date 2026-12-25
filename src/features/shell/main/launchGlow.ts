export type LaunchGlowPhase = 'idle' | 'played' | 'skipped'

let phase: LaunchGlowPhase = 'idle'

export function launchGlowPhase(): LaunchGlowPhase {
  return phase
}

export function cancelLaunchGlow(): void {
  if (phase === 'idle') {
    phase = 'skipped'
  }
}

export function claimLaunchGlow(eligible: boolean): boolean {
  if (phase !== 'idle') {
    return false
  }
  if (!eligible) {
    phase = 'skipped'
    return false
  }
  phase = 'played'
  return true
}
