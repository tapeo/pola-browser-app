import { useCallback, useEffect, useState } from 'react'
import type { CSSProperties, DragEvent } from 'react'
import type { Rect, TabDragEvent, TabDropZone, UiEvent, ViewState } from '@/shared/common/types'
import { invoke, usePolaView, useUiEvents } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { Icon, type IconName } from '@/shared/renderer/ui/Icon'
import { useThemeStyles } from '@/shared/renderer/useThemeStyles'

function rectStyle(rect: Rect | null): CSSProperties | undefined {
  if (!rect) {
    return undefined
  }
  return { left: rect.x, top: rect.y, width: rect.width, height: rect.height }
}

function TabDrop({ view }: { view: ViewState }) {
  useThemeStyles(view)
  const [drag, setDrag] = useState<TabDragEvent | null>(null)
  const [hovered, setHovered] = useState<TabDropZone | null>(null)

  const onUi = useCallback((event: UiEvent) => {
    if (event.type !== 'tab-drag') {
      return
    }
    const next = event as TabDragEvent
    if (!next.active || !next.main || !next.panel) {
      setDrag(null)
      setHovered(null)
      return
    }
    setDrag(next)
  }, [])
  useUiEvents(onUi)

  useEffect(() => {
    void invoke('spaces.tabDragSync', {})
  }, [])

  const endDrag = useCallback(() => {
    setDrag(null)
    setHovered(null)
    void invoke('spaces.tabDragEnd', {})
  }, [])

  useEffect(() => {
    if (!drag) {
      return undefined
    }
    const onKeyDown = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key === 'Escape') {
        endDrag()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [drag, endDrag])

  if (!drag) {
    return null
  }
  const tabId = drag.tabId
  const canMain = tabId !== null && tabId !== view.activeTabId
  const canPanel = tabId !== null && (tabId !== view.panelTabId || drag.panelMode === 'closed')
  const zoneHandlers = (zone: TabDropZone, allowed: boolean) => ({
    onDragEnter: (event: DragEvent<HTMLDivElement>) => {
      if (!allowed) {
        return
      }
      event.preventDefault()
      event.dataTransfer.dropEffect = 'move'
    },
    onDragOver: (event: DragEvent<HTMLDivElement>) => {
      if (!allowed) {
        event.dataTransfer.dropEffect = 'none'
        setHovered((current) => (current === zone ? null : current))
        return
      }
      event.preventDefault()
      event.stopPropagation()
      event.dataTransfer.dropEffect = 'move'
      setHovered((current) => (current === zone ? current : zone))
    },
    onDragLeave: (event: DragEvent<HTMLDivElement>) => {
      const related = event.relatedTarget as Node | null
      if (related && event.currentTarget.contains(related)) {
        return
      }
      setHovered((current) => (current === zone ? null : current))
    },
    onDrop: (event: DragEvent<HTMLDivElement>) => {
      if (!allowed) {
        event.preventDefault()
        event.stopPropagation()
        endDrag()
        return
      }
      event.preventDefault()
      event.stopPropagation()
      setHovered(null)
      void invoke('spaces.tabDragDrop', { tabId: tabId ?? undefined, target: zone })
    }
  })
  const mainHovered = hovered === 'main' && canMain
  const panelHovered = hovered === 'panel' && canPanel
  let mainClass = 'tab-drop-zone tab-drop-main'
  if (mainHovered) {
    mainClass += ' hovered'
  }
  let panelClass = 'tab-drop-zone tab-drop-panel'
  if (panelHovered) {
    panelClass += ' hovered'
  } else if (drag.panelMode === 'closed') {
    panelClass += ' hint'
  }
  let panelIcon: IconName = 'panelRight'
  if (drag.panelMode === 'closed') {
    panelIcon = 'panelRightOpen'
  }
  return (
    <div
      className="tab-drop-root"
      data-region="tab-drop"
      onDragOver={(event) => {
        event.preventDefault()
      }}
      onDrop={(event) => {
        event.preventDefault()
        event.stopPropagation()
        endDrag()
      }}
    >
      <div
        className={mainClass}
        data-testid="tab-drop-main"
        data-part="tab-drop-zone"
        data-drop-zone="main"
        data-hovered={mainHovered ? 'true' : 'false'}
        data-panel-mode={drag.panelMode}
        style={rectStyle(drag.main)}
        {...zoneHandlers('main', canMain)}
      >
        <div className="tab-drop-frame" data-part="tab-drop-frame" />
        {mainHovered ? (
          <div className="tab-drop-pill" data-part="tab-drop-pill">
            <Icon name="panelLeftOpen" size={14} />
            <span>{t('Open as main tab')}</span>
          </div>
        ) : null}
      </div>
      <div
        className={panelClass}
        data-testid="tab-drop-panel"
        data-part="tab-drop-zone"
        data-drop-zone="panel"
        data-hovered={panelHovered ? 'true' : 'false'}
        data-panel-mode={drag.panelMode}
        style={rectStyle(drag.panel)}
        {...zoneHandlers('panel', canPanel)}
      >
        <div className="tab-drop-frame" data-part="tab-drop-frame" />
        {panelHovered ? (
          <div className="tab-drop-pill" data-part="tab-drop-pill">
            <Icon name={panelIcon} size={14} />
            <span>{t('Open in side panel')}</span>
          </div>
        ) : null}
      </div>
    </div>
  )
}

export function TabDropPage() {
  const view = usePolaView()
  if (!view) {
    return null
  }
  return <TabDrop view={view} />
}
