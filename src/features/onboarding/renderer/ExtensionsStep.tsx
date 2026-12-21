import { useState } from 'react'
import type { ReactNode } from 'react'
import type { StoreInstallResult, ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { Button, FormGroup, FormRow } from '@/shared/renderer/ui/components'
import { RECOMMENDED_EXTENSIONS } from '../shared/recommendedExtensions'
import { extensionRowState } from './extensionRowState'

function withoutElement(source: Set<string>, id: string): Set<string> {
  const next = new Set(source)
  next.delete(id)
  return next
}

export function ExtensionsStep({ view }: { view: ViewState }): ReactNode {
  const [pending, setPending] = useState<Set<string>>(() => new Set())
  const [failed, setFailed] = useState<Set<string>>(() => new Set())
  const [added, setAdded] = useState<Set<string>>(() => new Set())

  const installedIds = new Set<string>(added)
  for (const extension of view.extensions) {
    if (extension.available) {
      installedIds.add(extension.id)
    }
  }

  const markInstalled = (id: string): void => {
    setAdded((previous) => new Set(previous).add(id))
    setPending((previous) => withoutElement(previous, id))
    setFailed((previous) => withoutElement(previous, id))
  }

  const markFailed = (id: string): void => {
    setFailed((previous) => new Set(previous).add(id))
    setPending((previous) => withoutElement(previous, id))
  }

  const add = async (id: string): Promise<void> => {
    setPending((previous) => new Set(previous).add(id))
    setFailed((previous) => withoutElement(previous, id))
    const result = await invoke('extensions.installFromStore', { extensionId: id })
    if (!result.ok) {
      markFailed(id)
      return
    }
    const payload = result.result as StoreInstallResult | undefined
    if (!payload) {
      markFailed(id)
      return
    }
    if (payload.status === 'installed' || payload.status === 'already-installed') {
      markInstalled(id)
      return
    }
    if (payload.status === 'failed') {
      markFailed(id)
      return
    }
    if (payload.status === 'in-progress') {
      return
    }
    setPending((previous) => withoutElement(previous, id))
  }

  const rows: ReactNode[] = []
  for (const extension of RECOMMENDED_EXTENSIONS) {
    const state = extensionRowState(extension.id, installedIds, pending, failed)
    let sub = t(extension.description)
    let wrapperClass = 'welcome-extension-row'
    let control: ReactNode = null
    if (state === 'installing') {
      control = (
        <Button small disabled>
          {t('Adding…')}
        </Button>
      )
    } else if (state === 'installed') {
      control = <span className="welcome-value">{t('Added')}</span>
    } else if (state === 'failed') {
      sub = t("Couldn't download it. Check your connection and try again.")
      wrapperClass += ' has-error'
      control = (
        <Button small data-extension-id={extension.id} onClick={() => void add(extension.id)}>
          {t('Try again')}
        </Button>
      )
    } else {
      control = (
        <Button small data-extension-id={extension.id} onClick={() => void add(extension.id)}>
          {t('Add')}
        </Button>
      )
    }
    rows.push(
      <div key={extension.id} className={wrapperClass}>
        <FormRow label={extension.name} sub={sub}>
          {control}
        </FormRow>
      </div>
    )
  }

  return (
    <div className="welcome-extensions">
      <FormGroup>{rows}</FormGroup>
    </div>
  )
}
