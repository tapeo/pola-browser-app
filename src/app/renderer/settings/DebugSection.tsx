import { useState } from 'react'
import type { LicenseView, UpdaterView } from '@/shared/common/types'
import { invokeOrThrow } from '@/shared/renderer/pola'
import { Button, FormGroup, FormRow } from '@/shared/renderer/ui/components'

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

const UPDATER_DEBUG_STATES = [
  ['up_to_date', 'Up to date'],
  ['available', 'Available'],
  ['downloading', 'Downloading'],
  ['ready', 'Ready'],
  ['not_in_applications', 'Not in Applications'],
  ['self_built', 'Self-built'],
  ['error', 'Error'],
  ['reset', 'Reset']
] as const

export function DebugSection({
  license,
  updater
}: {
  license: LicenseView | undefined
  updater: UpdaterView | undefined
}) {
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const run = async (command: string, args?: unknown) => {
    setWorking(true)
    setError(null)
    try {
      await invokeOrThrow(command, args)
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setWorking(false)
    }
  }

  const setTrial = (daysAgo: number) => run('license.debug.setTrialDaysAgo', { daysAgo })
  const setUpdateState = (state: (typeof UPDATER_DEBUG_STATES)[number][0]) =>
    run('updater.debug.setState', { state })

  return (
    <div className="settings-section">
      <h2>Debug</h2>
      <p className="settings-hint">
        Hidden tools for previews and development. Click the version value five times quickly in Settings › About to show or hide this section.
      </p>
      {error ? <div className="settings-error">{error}</div> : null}
      <FormGroup>
        <FormRow
          label="License trial"
          sub={`Current status: ${license?.status ?? 'unknown'}. These actions clear the active license so the trial state is visible.`}
        >
          <Button small disabled={working} onClick={() => void setTrial(0)}>
            Fresh trial
          </Button>
          <Button small disabled={working} onClick={() => void setTrial(4)}>
            3 days left
          </Button>
          <Button small disabled={working} onClick={() => void setTrial(6)}>
            1 day left
          </Button>
          <Button small disabled={working} onClick={() => void setTrial(8)}>
            Trial expired
          </Button>
          <Button small disabled={working} onClick={() => void run('license.debug.resetTrial')}>
            Reset trial
          </Button>
        </FormRow>
        <FormRow
          label="Updater preview"
          sub={`Current status: ${updater ? `${updater.capability} · ${updater.status}` : 'unknown'}`}
        >
          {UPDATER_DEBUG_STATES.map(([state, label]) => (
            <Button
              key={state}
              small
              disabled={working}
              data-testid={`updater-debug-${state}`}
              onClick={() => void setUpdateState(state)}
            >
              {label}
            </Button>
          ))}
        </FormRow>
      </FormGroup>
    </div>
  )
}
