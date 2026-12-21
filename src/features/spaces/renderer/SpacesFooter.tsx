import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { DragEvent, KeyboardEvent, ReactNode } from 'react'
import type { ViewState } from '@/shared/common/types'
import { invoke, useUiEvents } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { Icon } from '@/shared/renderer/ui/Icon'
import { IconButton } from '@/shared/renderer/ui/components'
import { playClickBounce } from '@/shared/renderer/ui/clickBounce'
import { getDraggingTab, setDraggingTab, subscribeDragging } from './drag'

interface Props {
  view: ViewState
}

interface Anchor {
  top: number
  left: number
  width: number
  height: number
}

const TOOLTIP_ID = 'space-tooltip'
const TIP_DELAY = 400
const WARM_AFTER_HIDE = 300
const PENDING_RENAME_TIMEOUT = 1200
const EDGE_INSET = 8
const TIP_GAP = 6

function anchorOf(element: Element): Anchor {
  const rect = element.getBoundingClientRect()
  return { top: rect.top, left: rect.left, width: rect.width, height: rect.height }
}

export function SpacesFooter({ view }: Props) {
  const [overSpace, setOverSpace] = useState<string | null>(null)
  const [tipSpaceId, setTipSpaceId] = useState<string | null>(null)
  const [tipAnchor, setTipAnchor] = useState<Anchor | null>(null)
  const [tipInstant, setTipInstant] = useState(false)
  const [renameSpaceId, setRenameSpaceId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [renameAnchor, setRenameAnchor] = useState<Anchor | null>(null)
  const [pendingRenameId, setPendingRenameId] = useState<string | null>(null)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const [chooserOpen, setChooserOpen] = useState(false)

  const createButtonRef = useRef<HTMLButtonElement | null>(null)
  const spaceOptionRef = useRef<HTMLButtonElement | null>(null)
  const folderOptionRef = useRef<HTMLButtonElement | null>(null)
  const buttonRefs = useRef(new Map<string, HTMLButtonElement>())
  const shownTipRef = useRef<string | null>(null)
  const tipTimer = useRef<number | null>(null)
  const warmRef = useRef(false)
  const warmTimer = useRef<number | null>(null)
  const floatingRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const clearTipTimer = useCallback(() => {
    if (tipTimer.current !== null) {
      window.clearTimeout(tipTimer.current)
      tipTimer.current = null
    }
  }, [])

  const clearWarmTimer = useCallback(() => {
    if (warmTimer.current !== null) {
      window.clearTimeout(warmTimer.current)
      warmTimer.current = null
    }
  }, [])

  const hideTip = useCallback(() => {
    clearTipTimer()
    if (shownTipRef.current !== null) {
      shownTipRef.current = null
      setTipSpaceId(null)
    }
    if (warmRef.current) {
      clearWarmTimer()
      warmTimer.current = window.setTimeout(() => {
        warmTimer.current = null
        warmRef.current = false
      }, WARM_AFTER_HIDE)
    }
  }, [clearTipTimer, clearWarmTimer])

  const showTip = useCallback(
    (spaceId: string, anchor: Anchor, instant: boolean) => {
      clearTipTimer()
      clearWarmTimer()
      warmRef.current = true
      shownTipRef.current = spaceId
      setTipInstant(instant)
      setTipAnchor(anchor)
      setTipSpaceId(spaceId)
    },
    [clearTipTimer, clearWarmTimer]
  )

  const closeRename = useCallback(() => {
    setRenameSpaceId(null)
    setRenameAnchor(null)
    setRenameDraft('')
    setPos(null)
  }, [])

  const startRename = useCallback(
    (spaceId: string, name: string) => {
      hideTip()
      const button = buttonRefs.current.get(spaceId)
      if (button) {
        button.scrollIntoView({ inline: 'nearest', block: 'nearest' })
      }
      setRenameSpaceId(spaceId)
      setRenameDraft(name)
      setRenameAnchor(null)
      setPos(null)
      requestAnimationFrame(() => {
        const node = buttonRefs.current.get(spaceId)
        if (!node) {
          return
        }
        setRenameAnchor(anchorOf(node))
      })
    },
    [hideTip]
  )

  useEffect(() => {
    return subscribeDragging(() => {
      if (!getDraggingTab()) {
        setOverSpace(null)
        hideTip()
      }
    })
  }, [hideTip])

  useEffect(() => {
    return () => {
      clearTipTimer()
      clearWarmTimer()
    }
  }, [clearTipTimer, clearWarmTimer])

  useUiEvents((event) => {
    if (event.type === 'space-rename' && typeof event.spaceId === 'string') {
      setPendingRenameId(event.spaceId)
    }
  })

  useEffect(() => {
    if (!pendingRenameId) {
      return
    }
    const timeout = window.setTimeout(() => {
      setPendingRenameId(null)
    }, PENDING_RENAME_TIMEOUT)
    return () => {
      window.clearTimeout(timeout)
    }
  }, [pendingRenameId])

  useEffect(() => {
    if (!pendingRenameId) {
      return
    }
    const space = view.spaces.find((item) => item.id === pendingRenameId)
    if (!space) {
      return
    }
    if (!buttonRefs.current.get(space.id)) {
      return
    }
    setPendingRenameId(null)
    startRename(space.id, space.name)
  }, [pendingRenameId, view, startRename])

  useEffect(() => {
    if (renameSpaceId && !view.spaces.some((space) => space.id === renameSpaceId)) {
      closeRename()
    }
  }, [renameSpaceId, view.spaces, closeRename])

  useEffect(() => {
    if (!renameSpaceId || !renameAnchor) {
      return
    }
    const input = inputRef.current
    if (input) {
      input.focus()
      input.select()
    }
  }, [renameSpaceId, renameAnchor])

  const tipSpace = tipSpaceId !== null ? view.spaces.find((space) => space.id === tipSpaceId) : null
  const showTipEl = renameSpaceId === null && tipSpaceId !== null && tipAnchor !== null && Boolean(tipSpace)
  const showRenameEl = renameSpaceId !== null && renameAnchor !== null
  const floatingKey = showRenameEl ? `rename:${renameSpaceId}` : showTipEl ? `tip:${tipSpaceId}` : null
  const floatAnchor = showRenameEl ? renameAnchor : showTipEl ? tipAnchor : null

  useLayoutEffect(() => {
    if (!floatingKey || !floatAnchor) {
      setPos(null)
      return
    }
    const element = floatingRef.current
    if (!element) {
      return
    }
    const width = element.offsetWidth
    const height = element.offsetHeight
    const centered = floatAnchor.left + floatAnchor.width / 2 - width / 2
    const maxLeft = Math.max(EDGE_INSET, window.innerWidth - EDGE_INSET - width)
    const left = Math.min(Math.max(EDGE_INSET, centered), maxLeft)
    const top = floatAnchor.top - height - TIP_GAP
    setPos({ left, top })
  }, [floatingKey, floatAnchor])

  const dropOnSpace = (spaceId: string) => {
    const tabId = getDraggingTab()
    if (!tabId) {
      return
    }
    void invoke('tabs.moveToSpace', { tabId, spaceId })
    setDraggingTab(null)
    setOverSpace(null)
    hideTip()
  }

  const dismissChooser = useCallback(() => {
    setChooserOpen(false)
    createButtonRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!chooserOpen) {
      return
    }
    spaceOptionRef.current?.focus()
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Escape') {
        return
      }
      event.preventDefault()
      dismissChooser()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [chooserOpen, dismissChooser])

  const handleChooserKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab') {
      return
    }
    const options: HTMLButtonElement[] = []
    if (spaceOptionRef.current) {
      options.push(spaceOptionRef.current)
    }
    if (folderOptionRef.current) {
      options.push(folderOptionRef.current)
    }
    if (options.length === 0) {
      return
    }
    const current = options.indexOf(document.activeElement as HTMLButtonElement)
    let next = current + 1
    if (event.shiftKey) {
      next = current - 1
    }
    if (next < 0) {
      next = options.length - 1
    }
    if (next >= options.length) {
      next = 0
    }
    event.preventDefault()
    options[next].focus()
  }

  const createSpaceFromChooser = () => {
    setChooserOpen(false)
    void invoke('spaces.create')
  }

  const createFolderFromChooser = () => {
    setChooserOpen(false)
    void invoke('spaces.newFolder')
  }

  const activeSpacePrivate = Boolean(view.spaces.find((space) => space.id === view.activeSpaceId)?.private)

  const submitRename = () => {
    if (!renameSpaceId) {
      return
    }
    const current = view.spaces.find((space) => space.id === renameSpaceId)
    const name = renameDraft.trim()
    const spaceId = renameSpaceId
    closeRename()
    if (name && (!current || name !== current.name)) {
      void invoke('spaces.rename', { spaceId, name })
    }
  }

  const floatingStyle = pos
    ? { left: pos.left, top: pos.top }
    : { left: 0, top: 0, visibility: 'hidden' as const }

  let folderOption: ReactNode = (
    <button
      ref={folderOptionRef}
      type="button"
      className="space-create-option"
      onClick={(event) => {
        playClickBounce(event.currentTarget)
        createFolderFromChooser()
      }}
    >
      <Icon name="folder" size={16} />
      <span>{t('Folder')}</span>
    </button>
  )
  if (activeSpacePrivate) {
    folderOption = null
  }
  let chooserNode: ReactNode = null
  if (chooserOpen) {
    chooserNode = (
      <div className="space-create-scrim" onClick={dismissChooser}>
        <div
          className="space-create-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="space-create-title"
          onClick={(event) => {
            event.stopPropagation()
          }}
          onKeyDown={handleChooserKeyDown}
        >
          <div id="space-create-title" className="space-create-title">
            {t('Create new')}
          </div>
          <button
            ref={spaceOptionRef}
            type="button"
            className="space-create-option"
            onClick={(event) => {
              playClickBounce(event.currentTarget)
              createSpaceFromChooser()
            }}
          >
            <Icon name="plus" size={16} />
            <span>{t('Space')}</span>
          </button>
          {folderOption}
        </div>
      </div>
    )
  }

  return (
    <>
      <div
        className="spaces-row"
        onScroll={() => {
          hideTip()
        }}
      >
        {view.spaces.map((space) => {
          const active = space.id === view.activeSpaceId
          let className = 'space-button'
          if (active) {
            className += ' active'
          }
          if (space.private) {
            className += ' private'
          }
          if (overSpace === space.id) {
            className += ' drop-over'
          }
          const describedBy = showTipEl && tipSpaceId === space.id ? TOOLTIP_ID : undefined
          let spaceLabel = space.name
          let spaceFace: ReactNode = space.emoji
          if (space.private) {
            spaceLabel = t('Private browsing')
            spaceFace = <Icon name="private" size={14} />
          }
          return (
            <button
              key={space.id}
              ref={(node) => {
                if (node) {
                  buttonRefs.current.set(space.id, node)
                } else {
                  buttonRefs.current.delete(space.id)
                }
              }}
              className={className}
              aria-label={spaceLabel}
              aria-describedby={describedBy}
              onClick={(event) => {
                playClickBounce(event.currentTarget)
                void invoke('spaces.activate', { spaceId: space.id })
              }}
              onDoubleClick={() => {
                if (!space.private) {
                  startRename(space.id, space.name)
                }
              }}
              onMouseEnter={(event) => {
                if (renameSpaceId) {
                  return
                }
                const anchor = anchorOf(event.currentTarget)
                if (warmRef.current) {
                  showTip(space.id, anchor, true)
                  return
                }
                clearTipTimer()
                tipTimer.current = window.setTimeout(() => {
                  tipTimer.current = null
                  showTip(space.id, anchor, false)
                }, TIP_DELAY)
              }}
              onMouseLeave={() => {
                clearTipTimer()
                if (shownTipRef.current === space.id) {
                  hideTip()
                }
              }}
              onMouseDown={() => {
                clearTipTimer()
                if (shownTipRef.current === space.id) {
                  hideTip()
                }
              }}
              onContextMenu={(event) => {
                event.preventDefault()
                hideTip()
                void invoke('spaces.contextMenu', { kind: 'space', id: space.id })
              }}
              onDragOver={(event: DragEvent) => {
                event.preventDefault()
                setOverSpace(space.id)
                if (renameSpaceId === null && shownTipRef.current !== space.id) {
                  showTip(space.id, anchorOf(event.currentTarget), true)
                }
              }}
              onDragLeave={() => {
                setOverSpace((current) => (current === space.id ? null : current))
                if (shownTipRef.current === space.id) {
                  hideTip()
                }
              }}
              onDrop={(event: DragEvent) => {
                event.preventDefault()
                event.stopPropagation()
                dropOnSpace(space.id)
              }}
            >
              {spaceFace}
            </button>
          )
        })}
        <IconButton
          ref={createButtonRef}
          icon="plus"
          label={t('New space or folder')}
          onClick={() => setChooserOpen(true)}
        />
      </div>
      {chooserNode}
      {showRenameEl ? (
        <div ref={floatingRef} className="space-rename-popover" style={floatingStyle}>
          <input
            ref={inputRef}
            className="inline-input space-rename-input"
            aria-label={t('Rename space')}
            placeholder={t('Space name')}
            value={renameDraft}
            onChange={(event) => setRenameDraft(event.target.value)}
            onBlur={() => {
              closeRename()
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault()
                submitRename()
              } else if (event.key === 'Escape') {
                event.preventDefault()
                closeRename()
              }
            }}
          />
        </div>
      ) : showTipEl && tipSpace ? (
        <div
          ref={floatingRef}
          id={TOOLTIP_ID}
          role="tooltip"
          className={'space-tooltip' + (tipInstant ? ' instant' : '')}
          style={floatingStyle}
        >
          {tipSpace.name}
        </div>
      ) : null}
    </>
  )
}
