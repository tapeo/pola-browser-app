import { memo, useMemo } from 'react'
import type { DragEvent, ReactNode } from 'react'
import { isPrivateProfileId } from '@/shared/common/profiles'
import { siteLabel } from '@/shared/common/url'
import type { TabView, ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { IconButton } from '@/shared/renderer/ui/components'
import { Icon } from '@/shared/renderer/ui/Icon'
import type { DropMark } from '../shared/sidebarDrop'
import { TabAudioBadge, TabCountBadge, tabBadge } from './TabBadges'
import { TabIcon } from './TabIcon'
import { dropMarkClass, dropMarkStyle } from './dropMark'
import { getDraggingTab, prepareTabDrag, setDraggingTab, useDraggingTab } from './drag'
import { tabAction } from './tabAction'
import { prewarmPointerDown, prewarmPointerEnter, prewarmPointerLeave } from './tabPrewarm'

export interface StripDropTarget {
  tabId: string
  position: 'before' | 'after'
}

interface Props {
  view: ViewState
  tab: TabView
  defaultProfileId: string
  depth: number
  inFolder: boolean
  mark: DropMark | null
  collapsed: boolean
  nextId?: string | null
  dropTarget?: StripDropTarget | null
  setDropTarget?: (target: StripDropTarget | null) => void
  dropTo?: (tabId: string, position: 'before' | 'after', nextId: string | null) => void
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

function StripTabComponent({
  view,
  tab,
  defaultProfileId,
  depth,
  inFolder,
  mark,
  collapsed,
  nextId,
  dropTarget,
  setDropTarget,
  dropTo
}: Props): ReactNode {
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
  const placement = view.placements[id]
  const action = tabAction(placement?.kind, runtime.loaded)
  let tooltip = title
  if (inPanel) {
    tooltip = t('Shown in side panel')
  } else if (inOtherWindow) {
    tooltip = t('Open in another window')
  } else if (showProfile && profile) {
    tooltip = `${title} · ${t('{name} profile', { name: profile.name })}`
  }
  let className = 'strip-tab' + dropMarkClass(mark, id)
  if (inFolder) {
    className += ' in-folder'
  }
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
  if (collapsed) {
    className += ' collapsed'
  }
  if (dropTo && dropTarget && dropTarget.tabId === id) {
    if (dropTarget.position === 'before') {
      className += ' drop-before'
    } else {
      className += ' drop-after'
    }
  }
  const style = dropMarkStyle(mark, id, depth)
  return (
    <div
      className={className}
      style={style}
      data-strip-tab={id}
      data-flip-id={`tab:${id}`}
      data-collapsed={collapsed ? '' : undefined}
      data-line-kind="tab"
      data-line-id={id}
      data-line-depth={depth}
      data-testid="strip-tab"
      data-part="tab-row"
      data-active={active ? 'true' : 'false'}
      data-unloaded={runtime.loaded ? 'false' : 'true'}
      title={tooltip}
      draggable
      onPointerEnter={() => prewarmPointerEnter(tab)}
      onPointerLeave={() => prewarmPointerLeave(id)}
      onPointerDown={(event) => {
        prepareTabDrag()
        prewarmPointerDown(event, tab)
      }}
      onDragStart={(event: DragEvent) => {
        setDraggingTab(id)
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', id)
      }}
      onDragEnd={() => {
        setDraggingTab(null)
        if (setDropTarget) {
          setDropTarget(null)
        }
      }}
      onDragOver={(event: DragEvent) => {
        if (!dropTo || !getDraggingTab()) {
          return
        }
        event.preventDefault()
        event.stopPropagation()
        if (setDropTarget) {
          setDropTarget({ tabId: id, position: dropPosition(event, id) })
        }
      }}
      onDrop={(event: DragEvent) => {
        if (!dropTo || !getDraggingTab()) {
          return
        }
        event.preventDefault()
        event.stopPropagation()
        let targetNextId: string | null = null
        if (nextId !== undefined) {
          targetNextId = nextId
        }
        dropTo(id, dropPosition(event, id), targetNextId)
        if (setDropTarget) {
          setDropTarget(null)
        }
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
        {action ? (
          <IconButton
            small
            icon={action.icon}
            label={action.label}
            title={action.label}
            onClick={() => void invoke(action.command, { tabId: id })}
          />
        ) : null}
      </span>
    </div>
  )
}

export const StripTab = memo(StripTabComponent)
