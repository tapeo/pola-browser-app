import { memo, useMemo } from 'react'
import type { DragEvent } from 'react'
import { isPrivateProfileId } from '@/shared/common/profiles'
import { siteLabel } from '@/shared/common/url'
import type { TabView, ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { IconButton } from '@/shared/renderer/ui/components'
import { Icon, type IconName } from '@/shared/renderer/ui/Icon'
import { playClickBounce } from '@/shared/renderer/ui/clickBounce'
import { TabAudioBadge, TabCountBadge, TabProfileEmoji, tabBadge, tabProfile } from './TabBadges'
import { TabIcon } from './TabIcon'
import { getDraggingTab, prepareTabDrag, setDraggingTab, useDraggingTab } from './drag'
import { dropMarkClass, dropMarkStyle } from './dropMark'
import type { DropMark } from '../shared/sidebarDrop'

export interface DropTarget {
  tabId: string
  position: 'before' | 'after'
}

interface Props {
  view: ViewState
  tab: TabView
  defaultProfileId: string
  nextId?: string | null
  dropTarget?: DropTarget | null
  setDropTarget?: (target: DropTarget | null) => void
  dropTo?: (tabId: string, position: 'before' | 'after', nextId: string | null) => void
  lineDepth?: number
  dropMark?: DropMark | null
  small?: boolean
}

function dropPosition(event: DragEvent): 'before' | 'after' {
  const rect = event.currentTarget.getBoundingClientRect()
  if (event.clientY < rect.top + rect.height / 2) {
    return 'before'
  }
  return 'after'
}

function TabRowComponent({ view, tab, defaultProfileId, nextId, dropTarget, setDropTarget, dropTo, lineDepth, dropMark, small }: Props) {
  const runtime = tab.runtime
  const draggingTab = useDraggingTab()
  const active = view.activeTabId === tab.record.id
  const inPanel = view.panelTabId === tab.record.id
  const previewInfo = view.linkPreview
  let previewTab: TabView | null = null
  if (previewInfo && previewInfo.parentTabId === tab.record.id && previewInfo.previewTabId) {
    previewTab = view.tabs[previewInfo.previewTabId] ?? null
  }
  const placement = view.placements[tab.record.id]
  const privateTab = isPrivateProfileId(tab.record.profileId)
  const profile = tabProfile(view, tab)
  const badge = tabBadge(view, tab)
  const showProfile = !privateTab && placement?.kind !== 'essential' && tab.record.profileId !== defaultProfileId
  let lineDepthValue = 0
  if (lineDepth !== undefined) {
    lineDepthValue = lineDepth
  }
  let className = 'tab-row'
  if (active) {
    className += ' active'
  }
  if (!runtime.loaded) {
    className += ' unloaded'
  }
  if (runtime.crashed) {
    className += ' crashed'
  }
  if (inPanel) {
    className += ' in-panel'
  }
  if (tab.inOtherWindow) {
    className += ' in-other-window'
  }
  if (privateTab) {
    className += ' private'
  }
  if (draggingTab === tab.record.id) {
    className += ' dragging'
  }
  if (small) {
    className += ' tab-row-small'
  }
  const mark = dropMark ?? null
  className += dropMarkClass(mark, tab.record.id)
  if (dropTarget && dropTarget.tabId === tab.record.id) {
    if (dropTarget.position === 'before') {
      className += ' drop-before'
    } else {
      className += ' drop-after'
    }
  }
  const isRegular = placement?.kind === 'regular'
  const showAction = isRegular || runtime.loaded
  let actionIcon: IconName = 'minus'
  let actionLabel = t('Unload tab')
  let actionCommand = 'tabs.unload'
  if (isRegular) {
    actionIcon = 'close'
    actionLabel = t('Close tab')
    actionCommand = 'tabs.close'
  }
  let loadedFlag = 'false'
  if (!runtime.loaded) {
    loadedFlag = 'true'
  }
  const title = useMemo(() => siteLabel(tab.record.url) || t('New tab'), [tab.record.url])
  let rowTitle = title
  if (inPanel) {
    rowTitle = t('Shown in side panel')
  } else if (tab.inOtherWindow) {
    rowTitle = t('Open in another window')
  }
  const markStyle = dropMarkStyle(mark, tab.record.id, lineDepthValue)
  return (
    <div
      className={className}
      style={markStyle}
      data-testid="tab-row"
      data-part="tab-row"
      data-flip-id={`tab:${tab.record.id}`}
      data-active={active ? 'true' : 'false'}
      data-line-kind="tab"
      data-line-id={tab.record.id}
      data-line-depth={lineDepthValue}
      data-unloaded={loadedFlag}
      title={rowTitle}
      draggable
      onPointerDown={prepareTabDrag}
      onDragStart={(event: DragEvent) => {
        setDraggingTab(tab.record.id)
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', tab.record.id)
      }}
      onDragEnd={() => {
        setDraggingTab(null)
        if (setDropTarget) {
          setDropTarget(null)
        }
      }}
      onDragOver={(event: DragEvent) => {
        if (!dropTo) {
          return
        }
        if (!getDraggingTab()) {
          return
        }
        event.preventDefault()
        event.stopPropagation()
        if (setDropTarget) {
          setDropTarget({ tabId: tab.record.id, position: dropPosition(event) })
        }
      }}
      onDrop={(event: DragEvent) => {
        if (!dropTo) {
          return
        }
        if (!getDraggingTab()) {
          return
        }
        event.preventDefault()
        event.stopPropagation()
        let targetNextId: string | null = null
        if (nextId !== undefined) {
          targetNextId = nextId
        }
        dropTo(tab.record.id, dropPosition(event), targetNextId)
        if (setDropTarget) {
          setDropTarget(null)
        }
      }}
      onClick={(event) => {
        playClickBounce(event.currentTarget)
        void invoke('tabs.activate', { tabId: tab.record.id })
      }}
      onAuxClick={(event) => {
        if (event.button === 1) {
          void invoke('tabs.closeOrUnload', { tabId: tab.record.id })
        }
      }}
      onContextMenu={(event) => {
        event.preventDefault()
        void invoke('spaces.contextMenu', { kind: 'tab', id: tab.record.id })
      }}
    >
      <div className="tab-row-content">
      <span className="tab-icon-slot">
        <TabIcon tab={tab} badged={Boolean(badge)} />
        <TabCountBadge badge={badge} variant="row" />
      </span>
      {previewTab ? (
        <span className="tab-preview-badge" title={previewTab.record.title || siteLabel(previewTab.record.url)}>
          <TabIcon tab={previewTab} />
        </span>
      ) : null}
      <span className="tab-title">{title}</span>
      {runtime.crashed ? (
        <span className="tab-crash" title={t('This tab crashed')}>
          <Icon name="warning" size={13} />
        </span>
      ) : null}
      {privateTab ? (
        <span className="private-tab-badge" role="img" aria-label={t('Private tab')} title={t('Private tab')}>
          <Icon name="private" size={12} />
        </span>
      ) : null}
      <TabProfileEmoji profile={profile} show={showProfile} />
      <TabAudioBadge view={view} tab={tab} variant="row" />
      {showAction && (
        <span
          className="tab-action"
          onClick={(event) => {
            event.stopPropagation()
          }}
        >
          <IconButton
            small
            icon={actionIcon}
            label={actionLabel}
            title={actionLabel}
            onClick={() => void invoke(actionCommand, { tabId: tab.record.id })}
          />
        </span>
      )}
      </div>
    </div>
  )
}

function sameTabRow(left: Props, right: Props): boolean {
  if (
    left.defaultProfileId !== right.defaultProfileId ||
    left.nextId !== right.nextId ||
    left.lineDepth !== right.lineDepth ||
    left.small !== right.small ||
    left.setDropTarget !== right.setDropTarget ||
    left.dropTo !== right.dropTo ||
    left.dropMark !== right.dropMark
  ) {
    return false
  }
  if (left.dropTarget?.tabId !== right.dropTarget?.tabId || left.dropTarget?.position !== right.dropTarget?.position) {
    return false
  }
  const leftRecord = left.tab.record
  const rightRecord = right.tab.record
  if (
    leftRecord.id !== rightRecord.id ||
    leftRecord.url !== rightRecord.url ||
    leftRecord.favicon !== rightRecord.favicon ||
    leftRecord.profileId !== rightRecord.profileId
  ) {
    return false
  }
  const leftRuntime = left.tab.runtime
  const rightRuntime = right.tab.runtime
  if (
    leftRuntime.loaded !== rightRuntime.loaded ||
    leftRuntime.loading !== rightRuntime.loading ||
    leftRuntime.crashed !== rightRuntime.crashed ||
    leftRuntime.audible !== rightRuntime.audible ||
    leftRuntime.faviconPending !== rightRuntime.faviconPending ||
    leftRuntime.liveFavicon !== rightRuntime.liveFavicon
  ) {
    return false
  }
  if (
    left.view.activeTabId !== right.view.activeTabId ||
    left.view.panelTabId !== right.view.panelTabId ||
    Boolean(left.view.mutedTabs[leftRecord.id]) !== Boolean(right.view.mutedTabs[rightRecord.id]) ||
    tabBadge(left.view, left.tab)?.count !== tabBadge(right.view, right.tab)?.count
  ) {
    return false
  }
  if (
    left.view.linkPreview?.parentTabId !== right.view.linkPreview?.parentTabId ||
    left.view.linkPreview?.previewTabId !== right.view.linkPreview?.previewTabId
  ) {
    return false
  }
  const leftPreviewId = left.view.linkPreview?.parentTabId === leftRecord.id ? left.view.linkPreview?.previewTabId : null
  if (leftPreviewId) {
    const leftPreview = left.view.tabs[leftPreviewId]
    const rightPreview = right.view.tabs[leftPreviewId]
    if (
      !leftPreview ||
      !rightPreview ||
      leftPreview.record.favicon !== rightPreview.record.favicon ||
      leftPreview.record.title !== rightPreview.record.title ||
      leftPreview.runtime.liveFavicon !== rightPreview.runtime.liveFavicon ||
      leftPreview.runtime.faviconPending !== rightPreview.runtime.faviconPending
    ) {
      return false
    }
  }
  const leftPlacement = left.view.placements[leftRecord.id]
  const rightPlacement = right.view.placements[rightRecord.id]
  if (leftPlacement?.kind !== rightPlacement?.kind) {
    return false
  }
  const leftProfile = left.view.profiles.find((item) => item.id === leftRecord.profileId)
  const rightProfile = right.view.profiles.find((item) => item.id === rightRecord.profileId)
  if (
    leftProfile?.emoji !== rightProfile?.emoji ||
    leftProfile?.name !== rightProfile?.name ||
    leftProfile?.color !== rightProfile?.color
  ) {
    return false
  }
  return true
}

export const TabRow = memo(TabRowComponent, sameTabRow)
