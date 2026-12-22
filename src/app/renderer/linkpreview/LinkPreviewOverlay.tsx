import { useEffect } from 'react'
import type { CSSProperties, MouseEvent } from 'react'
import type { ViewState } from '@/shared/common/types'
import { invoke, usePolaView } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { shortcutForCommand, withShortcutTitle } from '@/shared/renderer/platform'
import { Icon } from '@/shared/renderer/ui/Icon'
import { useThemeStyles } from '@/shared/renderer/useThemeStyles'

function onBackdropMouseDown(event: MouseEvent<HTMLDivElement>): void {
  if (event.target !== event.currentTarget) {
    return
  }
  if (event.button !== 0) {
    return
  }
  void invoke('linkPreview.close')
}

export function LinkPreviewOverlay() {
  const view: ViewState | null = usePolaView()
  useThemeStyles(view)
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) {
        return
      }
      event.preventDefault()
      void invoke('linkPreview.close')
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [])
  if (!view || !view.linkPreview) {
    return null
  }
  const preview = view.linkPreview
  if (!preview.previewTabId || !preview.card) {
    return null
  }
  const card = preview.card
  const frameStyle: CSSProperties = {
    left: card.x,
    top: card.y,
    width: card.width,
    height: card.height
  }
  const actionsStyle: CSSProperties = {
    left: card.x + card.width + 10,
    top: card.y + 12
  }
  const openAsTabTitle = withShortcutTitle(t('Open preview as tab'), shortcutForCommand(view, 'linkPreview.openAsTab'))
  return (
    <div className="link-preview-overlay" onMouseDown={onBackdropMouseDown}>
      <div className="link-preview-frame" style={frameStyle} aria-hidden="true" />
      <div className="link-preview-actions" style={actionsStyle}>
        <button
          type="button"
          className="link-preview-action"
          aria-label={t('Open preview as tab')}
          title={openAsTabTitle}
          onClick={() => void invoke('linkPreview.openAsTab')}
        >
          <Icon name="expand" size={16} />
        </button>
        <button
          type="button"
          className="link-preview-action"
          aria-label={t('Open preview in side panel')}
          title={t('Open preview in side panel')}
          onClick={() => void invoke('linkPreview.openInPanel')}
        >
          <Icon name="panelRight" size={16} />
        </button>
        <button
          type="button"
          className="link-preview-action"
          aria-label={t('Close preview')}
          title={t('Close preview')}
          onClick={() => void invoke('linkPreview.close')}
        >
          <Icon name="close" size={16} />
        </button>
      </div>
    </div>
  )
}
