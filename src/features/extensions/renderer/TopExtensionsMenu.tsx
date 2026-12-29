import { useRef } from 'react'
import type { ReactNode } from 'react'
import type { ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { IconButton } from '@/shared/renderer/ui/components'
import { extensionActionName, sortActionsByName, useExtensionActions } from './actionsStore'

interface Props {
  view: ViewState
}

interface MenuSelection {
  kind: 'action' | 'options' | 'settings'
  extensionId?: string
}

function visibleProfileId(view: ViewState): string {
  const previewTabId = view.linkPreview?.previewTabId
  if (!previewTabId) {
    return view.activeProfileId
  }
  return view.tabs[previewTabId]?.record.profileId ?? view.activeProfileId
}

export function TopExtensionsMenu({ view }: Props): ReactNode {
  const buttonRef = useRef<HTMLButtonElement | null>(null)
  const activeProfileId = visibleProfileId(view)
  let partition: string | null = null
  if (activeProfileId) {
    partition = `persist:profile-${activeProfileId}`
  }
  const actions = useExtensionActions(partition)
  const orderedActions = sortActionsByName(actions, view.extensions)
  const openSettings = (): void => {
    void invoke('shell.openSettings', { section: 'extensions' })
  }
  const openMenu = async (): Promise<void> => {
    const tabId = view.activeWebContentsId
    if (!partition || !tabId || orderedActions.length === 0) {
      openSettings()
      return
    }
    const payload = {
      actions: orderedActions.map((action) => {
        const extension = view.extensions.find((item) => item.id === action.id)
        let hasOptions = false
        if (extension) {
          hasOptions = extension.hasOptions
        }
        return {
          id: action.id,
          name: extensionActionName(action, view.extensions),
          hasOptions
        }
      })
    }
    const response = await invoke('extensions.actionMenu', payload)
    if (!response.ok) {
      return
    }
    const selection = response.result as MenuSelection | null
    if (!selection) {
      return
    }
    if (selection.kind === 'settings') {
      openSettings()
      return
    }
    if (selection.kind === 'options' && selection.extensionId) {
      void invoke('extensions.openOptions', { extensionId: selection.extensionId, profileId: activeProfileId })
      return
    }
    if (selection.kind === 'action' && selection.extensionId) {
      const rect = buttonRef.current?.getBoundingClientRect()
      if (!rect || !window.browserAction) {
        return
      }
      void window.browserAction
        .activate(partition, {
          eventType: 'click',
          extensionId: selection.extensionId,
          tabId,
          alignment: 'bottom right',
          anchorRect: { x: rect.left, y: rect.top, width: rect.width, height: rect.height }
        })
        .catch(() => undefined)
    }
  }
  return (
    <IconButton
      ref={buttonRef}
      icon="extensions"
      label={t('Extensions')}
      title={t('Extensions')}
      onClick={() => void openMenu()}
    />
  )
}
