import { memo, useMemo } from 'react'
import type { DragEvent, ReactNode } from 'react'
import { isPrivateProfileId } from '@/shared/common/profiles'
import { siteLabel } from '@/shared/common/url'
import type { TabView, ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { IconButton } from '@/shared/renderer/ui/components'
import { Icon, type IconName } from '@/shared/renderer/ui/Icon'
import { TabAudioBadge, TabCountBadge, tabBadge } from './TabBadges'
import { TabIcon } from './TabIcon'
import { getDraggingTab, prepareTabDrag, setDraggingTab, useDraggingTab } from './drag'

export interface StripDropTarget {
  tabId: string
  position: 'before' | 'after'
}

interface Props {
  view: ViewState
  tab: TabView
  defaultProfileId: string
  nextId: string | null
  dropTarget: StripDropTarget | null
  setDropTarget: (target: StripDropTarget | null) => void
  dropTo: (tabId: string, position: 'before' | 'after', nextId: string | null) => void
}

function stripTabTitle(tab: TabView): string {
  const title = tab.record.title.trim()
  if (title) {
    return title
  }
  const site = siteLabel(tab.record.url)
  if (site) {
    return site
  }
  return t('New tab')
}

function dropPosition(event: DragEvent, _tabId: string): 'before' | 'after' {
  const rect = event.currentTarget.getBoundingClientRect()
  if (event.clientX < rect.left + rect.width / 2) {
    return 'before'
  }
  return 'after'
}

function StripTabComponent({ view, tab, defaultProfileId, nextId, dropTarget, setDropTarget, dropTo }: Props): ReactNode {
  const runtime = tab.runtime
  const id = tab.record.id
  const active = view.activeTabId === id
  const privateTab = isPrivateProfileId(tab.record.profileId)
  const profile = view.profiles.find((item) => item.id === tab.record.profileId)
  const showProfile = !privateTab && Boolean(profile) && tab.record.profileId !== defaultProfileId
  const inPanel = view.panelTabId === id
  const inOtherWindow = tab.inOtherWindow
  const draggingTab = useDraggingTab()
  const badge = tabBadge(view, tab)
  const title = useMemo(() => stripTabTitle(tab), [tab])
  let tooltip = title
  if (inPanel) {
    tooltip = t('Shown in side panel')
  } else if (inOtherWindow) {
    tooltip = t('Open in another window')
  } else if (showProfile && profile) {
    tooltip = `${title} · ${t('{name} profile', { name: profile.name })}`
  }
  let className = 'strip-tab'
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
  if (inOtherWindow) {
    className += ' in-other-window'
  }
  if (draggingTab === id) {
    className += ' dragging'
  }
  if (dropTarget && dropTarget.tabId === id) {
    if (dropTarget.position === 'before') {
      className += ' drop-before'
    } else {
      className += ' drop-after'
    }
  }
  const actionIcon: IconName = 'close'
  const actionLabel = t('Close tab')
  const actionCommand = 'tabs.close'
  return (
    <div
      className={className}
      data-strip-tab={id}
      data-testid="strip-tab"
      data-part="tab-row"
      data-active={active ? 'true' : 'false'}
      data-unloaded={runtime.loaded ? 'false' : 'true'}
      title={tooltip}
      draggable
      onPointerDown={prepareTabDrag}
      onDragStart={(event: DragEvent) => {
        setDraggingTab(id)
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', id)
      }}
      onDragEnd={() => {
        setDraggingTab(null)
        setDropTarget(null)
      }}
      onDragOver={(event: DragEvent) => {
        if (!getDraggingTab()) {
          return
        }
        event.preventDefault()
        event.stopPropagation()
        const position = dropPosition(event, id)
        setDropTarget({ tabId: id, position })
      }}
      onDrop={(event: DragEvent) => {
        if (!getDraggingTab()) {
          return
        }
        event.preventDefault()
        event.stopPropagation()
        dropTo(id, dropPosition(event, id), nextId)
        setDropTarget(null)
      }}
      onClick={() => void invoke('tabs.activate', { tabId: id })}
      onAuxClick={(event) => {
        if (event.button === 1) {
          void invoke('tabs.closeOrUnload', { tabId: id })
        }
      }}
      onContextMenu={(event) => {
        event.preventDefault()
        void invoke('spaces.contextMenu', { kind: 'tab', id })
      }}
    >
      <span className="tab-icon-slot">
        <TabIcon tab={tab} badged={Boolean(badge)} />
        <TabCountBadge badge={badge} variant="row" />
      </span>
      <span className="strip-tab-title">{title}</span>
      {showProfile && profile ? (
        <span
          className="strip-tab-profile"
          aria-hidden="true"
          style={{ background: `var(--profile-${profile.color})` }}
        />
      ) : null}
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
      <TabAudioBadge view={view} tab={tab} variant="row" />
      <span
        className="strip-tab-action"
        onClick={(event) => {
          event.stopPropagation()
        }}
      >
        <IconButton
          small
          icon={actionIcon}
          label={actionLabel}
          title={actionLabel}
          onClick={() => void invoke(actionCommand, { tabId: id })}
        />
      </span>
    </div>
  )
}

export const StripTab = memo(StripTabComponent)
