import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { DragEvent } from 'react'
import type { ViewState } from '@/shared/common/types'
import { invoke, useUiEvents } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { shortcutForCommand } from '@/shared/renderer/platform'
import { Button } from '@/shared/renderer/ui/components'
import { motionDurationMs, motionEasing, motionLengthPx, prefersReducedMotion } from '@/shared/renderer/ui/motion'
import { useListMotion } from '@/shared/renderer/ui/useListMotion'
import { rootItems } from '../shared/rootOrder'
import type { DropMark } from '../shared/sidebarDrop'
import { FolderItem, type FolderDnd, type NewFolderState } from './FolderItem'
import { FolderNewInput } from './FolderNewInput'
import { TabRow, type DropTarget } from './TabRow'
import { useSelectionSlide } from './useSelectionSlide'
import { getDraggingFolder, getDraggingTab, setDraggingFolder, setDraggingTab, subscribeDragging } from './drag'
import { resolvePinnedDropPlan, sameDropPlan, type DropPlanState } from './pinnedDrop'
import { nextSiblingId, sortedTabs } from './tabList'

interface Props {
  view: ViewState
  spaceId: string
  activeTabId: string | null
  interactive?: boolean
  enter?: { fromIndex: number; toIndex: number } | null
}

export function SpaceTree({ view, spaceId, activeTabId, interactive = true, enter = null }: Props) {
  const spaceView = useMemo<ViewState>(() => ({ ...view, activeSpaceId: spaceId, activeTabId }), [view, spaceId, activeTabId])
  const [dropPlan, setDropPlan] = useState<DropPlanState | null>(null)
  const [dropTarget, setDropTarget] = useState<DropTarget | null>(null)
  const [sectionOver, setSectionOver] = useState<string | null>(null)
  const [renamingFolder, setRenamingFolder] = useState<string | null>(null)
  const [folderDraft, setFolderDraft] = useState('')
  const [newFolder, setNewFolder] = useState<NewFolderState | null>(null)
  const pinnedRef = useRef<HTMLDivElement | null>(null)
  const treeRef = useRef<HTMLDivElement | null>(null)
  const enterConsumedRef = useRef(false)

  useEffect(() => {
    return subscribeDragging((item) => {
      if (item) {
        return
      }
      setDropTarget(null)
      setDropPlan(null)
      setSectionOver(null)
    })
  }, [])

  useUiEvents((event) => {
    if (!interactive) {
      return
    }
    if (event.type === 'folder-rename') {
      const folder = spaceView.folders.find((item) => item.id === event.folderId)
      if (folder) {
        setRenamingFolder(folder.id)
        setFolderDraft(folder.name)
      }
      return
    }
    if (event.type === 'folder-new') {
      let tabId: string | null = null
      if (event.tabId !== null && event.tabId !== undefined) {
        tabId = String(event.tabId)
      }
      let parentId: string | null = null
      if (event.parentId !== null && event.parentId !== undefined) {
        parentId = String(event.parentId)
      }
      setNewFolder({ tabId, parentId })
      setFolderDraft('')
      return
    }
  })

  const space = spaceView.spaces.find((item) => item.id === spaceId)
  const spaceFolders = useMemo(
    () => spaceView.folders.filter((folder) => folder.spaceId === spaceId),
    [spaceView.folders, spaceId]
  )
  const folderResetKey = useMemo(() => {
    const parts = [spaceId]
    for (const folder of spaceFolders) {
      parts.push(`${folder.id}:${folder.collapsed ? '1' : '0'}`)
    }
    parts.sort()
    return parts.join('|')
  }, [spaceFolders, spaceId])
  const structureSignature = useMemo(() => {
    const parts: string[] = [spaceId]
    for (const folder of spaceFolders) {
      parts.push(`f:${folder.id}:${folder.parentId ?? ''}:${folder.order}:${folder.collapsed ? '1' : '0'}`)
    }
    for (const [tabId, placement] of Object.entries(spaceView.placements)) {
      if (placement.kind === 'essential' || placement.spaceId !== spaceId || !spaceView.tabs[tabId]) {
        continue
      }
      parts.push(`t:${tabId}:${placement.kind}:${placement.folderId ?? ''}:${placement.order}`)
    }
    parts.sort()
    return parts.join('|')
  }, [spaceId, spaceFolders, spaceView.placements, spaceView.tabs])
  useSelectionSlide(treeRef, activeTabId, structureSignature)
  const layoutSignature = `${structureSignature}|${activeTabId ?? ''}`
  useListMotion(treeRef, { axis: 'y', signature: layoutSignature, resetKey: folderResetKey })
  useLayoutEffect(() => {
    if (!enter || enterConsumedRef.current) {
      return undefined
    }
    enterConsumedRef.current = true
    const container = treeRef.current
    if (!container || prefersReducedMotion()) {
      return undefined
    }
    const duration = motionDurationMs('--duration-fast', container, 0)
    if (duration <= 0) {
      return undefined
    }
    const distance = motionLengthPx('--space-3', container, 0)
    let direction = 1
    if (enter.toIndex < enter.fromIndex) {
      direction = -1
    }
    const animation = container.animate(
      [
        { opacity: 0, transform: `translateX(${direction * distance}px)` },
        { opacity: 1, transform: 'translateX(0px)' }
      ],
      { duration, easing: motionEasing('--ease-swift', container, 'ease') }
    )
    return () => {
      animation.cancel()
    }
  }, [enter])
  const dropTo = useCallback(
    (targetId: string, position: 'before' | 'after', nextId: string | null) => {
      const tabId = getDraggingTab()
      setDraggingTab(null)
      if (!tabId || tabId === targetId) {
        return
      }
      const placement = spaceView.placements[targetId]
      if (!placement) {
        return
      }
      let beforeTabId: string | null = nextId
      if (position === 'before') {
        beforeTabId = targetId
      }
      void invoke('tabs.moveTab', {
        tabId,
        kind: placement.kind,
        spaceId: placement.spaceId,
        folderId: placement.folderId,
        beforeTabId
      })
    },
    [spaceView.placements]
  )
  if (!space) {
    return null
  }
  const rootList = rootItems(spaceView.folders, spaceView.placements, spaceId).filter((item) => {
    if (item.type === 'folder') {
      return true
    }
    return Boolean(spaceView.tabs[item.id])
  })
  const regular = sortedTabs(spaceView, (tabId) => {
    const placement = spaceView.placements[tabId]
    return placement.kind === 'regular' && placement.spaceId === spaceId
  })
  const allSpaceIds = Object.entries(spaceView.placements)
    .filter(([tabId, placement]) => placement.kind !== 'essential' && placement.spaceId === spaceId && Boolean(spaceView.tabs[tabId]))
    .sort((a, b) => a[1].order - b[1].order)
    .map(([tabId]) => tabId)
  const hasRegularTabs = regular.length > 0

  const dropAtEnd = (kind: 'pinned' | 'regular', folderId: string | null) => {
    const tabId = getDraggingTab()
    if (!tabId) {
      return
    }
    setDraggingTab(null)
    void invoke('tabs.moveTab', { tabId, kind, spaceId, folderId, beforeTabId: null })
  }

  const submitTopFolder = (name: string) => {
    const pending = newFolder
    setNewFolder(null)
    setFolderDraft('')
    if (!name || !pending) {
      return
    }
    void invoke('spaces.createFolder', {
      spaceId,
      name,
      tabId: pending.tabId,
      parentId: null
    })
  }

  const cancelTopFolder = () => {
    setNewFolder(null)
    setFolderDraft('')
  }

  let dropMark: DropMark | null = null
  let intoFolderId: string | null = null
  if (dropPlan) {
    dropMark = dropPlan.plan.mark
    intoFolderId = dropPlan.plan.intoFolderId
  }
  const dnd: FolderDnd = { dropMark, intoFolderId }

  return (
    <div className="space-tree" data-part="tab-list" ref={treeRef}>
      <div
        className="pinned-section"
        ref={pinnedRef}
        onDragOver={(event: DragEvent) => {
          if (!getDraggingTab() && !getDraggingFolder()) {
            return
          }
          event.preventDefault()
          if (dropTarget) {
            setDropTarget(null)
          }
          if (sectionOver) {
            setSectionOver(null)
          }
          const next = resolvePinnedDropPlan(pinnedRef.current, spaceView, spaceFolders, spaceId, event.clientY)
          setDropPlan((current) => {
            if (sameDropPlan(current, next)) {
              return current
            }
            return next
          })
        }}
        onDragLeave={(event: DragEvent) => {
          const next = event.relatedTarget as Node | null
          if (next && event.currentTarget.contains(next)) {
            return
          }
          setDropPlan(null)
        }}
        onDrop={(event: DragEvent) => {
          const tabId = getDraggingTab()
          const folderId = getDraggingFolder()
          if (!tabId && !folderId) {
            return
          }
          event.preventDefault()
          event.stopPropagation()
          const next = resolvePinnedDropPlan(pinnedRef.current, spaceView, spaceFolders, spaceId, event.clientY)
          setDropPlan(null)
          if (tabId) {
            setDraggingTab(null)
            if (next && next.kind === 'tab') {
              void invoke('tabs.moveTab', {
                tabId,
                kind: 'pinned',
                spaceId,
                folderId: next.plan.folderId,
                beforeTabId: next.plan.beforeTabId,
                beforeFolderId: next.plan.beforeFolderId
              })
            }
            return
          }
          if (folderId) {
            setDraggingFolder(null)
            if (next && next.kind === 'folder') {
              void invoke('spaces.moveFolder', {
                folderId,
                parentId: next.plan.parentId,
                beforeFolderId: next.plan.beforeFolderId,
                beforeTabId: next.plan.beforeTabId
              })
            }
          }
        }}
      >
        {rootList.map((item) => {
          if (item.type === 'folder') {
            const folder = spaceView.folders.find((candidate) => candidate.id === item.id)
            if (!folder) {
              return null
            }
            return (
              <FolderItem
                key={folder.id}
                view={spaceView}
                folder={folder}
                depth={1}
                folders={spaceFolders}
                spaceId={spaceId}
                defaultProfileId={space.defaultProfileId}
                renamingFolder={renamingFolder}
                setRenamingFolder={setRenamingFolder}
                folderDraft={folderDraft}
                setFolderDraft={setFolderDraft}
                newFolder={newFolder}
                setNewFolder={setNewFolder}
                dnd={dnd}
              />
            )
          }
          const tab = spaceView.tabs[item.id]
          if (!tab) {
            return null
          }
          return (
            <TabRow
              key={tab.record.id}
              view={spaceView}
              tab={tab}
              defaultProfileId={space.defaultProfileId}
              lineDepth={0}
              dropMark={dropMark}
            />
          )
        })}
        {newFolder && newFolder.parentId === null ? (
          <FolderNewInput
            value={folderDraft}
            onChange={setFolderDraft}
            onCancel={cancelTopFolder}
            onSubmit={submitTopFolder}
          />
        ) : null}
      </div>

      {hasRegularTabs ? (
        <div
          className="regular-divider"
          onDragOver={(event: DragEvent) => {
            if (!getDraggingTab()) {
              return
            }
            event.preventDefault()
            setDropPlan(null)
            setSectionOver('regular')
          }}
          onDrop={(event: DragEvent) => {
            if (!getDraggingTab()) {
              return
            }
            event.preventDefault()
            setDropPlan(null)
            dropAtEnd('regular', null)
            setSectionOver(null)
          }}
        >
          <div className="regular-divider-line" aria-hidden="true" />
          <Button
            variant="plain"
            small
            className="regular-divider-clear"
            title={t('Close all unpinned tabs in this space')}
            aria-label={t('Close all unpinned tabs in this space')}
            onClick={() => void invoke('spaces.cleanRegular', { spaceId })}
          >
            {t('Clear')}
          </Button>
        </div>
      ) : null}

      <div
        className={'tab-list regular-list' + (sectionOver === 'regular' ? ' drop-section' : '')}
        onDragOver={(event: DragEvent) => {
          if (!getDraggingTab()) {
            return
          }
          if (event.target === event.currentTarget) {
            event.preventDefault()
            setDropPlan(null)
            setSectionOver('regular')
          }
        }}
        onDrop={(event: DragEvent) => {
          if (!getDraggingTab()) {
            return
          }
          if (event.target === event.currentTarget) {
            event.preventDefault()
            setDropPlan(null)
            dropAtEnd('regular', null)
            setSectionOver(null)
          }
        }}
      >
        {regular.map((tab) => (
          <TabRow
            key={tab.record.id}
            view={spaceView}
            tab={tab}
            defaultProfileId={space.defaultProfileId}
            nextId={nextSiblingId(tab.record.id, regular)}
            dropTarget={dropTarget}
            setDropTarget={setDropTarget}
            dropTo={dropTo}
          />
        ))}
      </div>
      {allSpaceIds.length === 0 ? (
        <div className="empty-hint">
          {shortcutForCommand(spaceView, 'tabs.new') ? t('Press {shortcut} to open a tab', { shortcut: shortcutForCommand(spaceView, 'tabs.new') ?? '' }) : t('Open a tab')}
        </div>
      ) : null}
    </div>
  )
}
