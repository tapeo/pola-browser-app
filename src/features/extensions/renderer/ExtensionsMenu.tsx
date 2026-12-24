import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type {
  CSSProperties,
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  ReactNode,
  RefObject
} from 'react'
import type { ViewState } from '@/shared/common/types'
import type { BrowserActionActivateDetails, ExtensionAction } from '@/shared/renderer/global'
import { t } from '@/shared/renderer/i18n'
import { IconButton } from '@/shared/renderer/ui/components'
import { Icon } from '@/shared/renderer/ui/Icon'
import {
  actionIconUrl,
  extensionActionName,
  resolveActionForTab,
  sortActionsByName,
  useExtensionActions
} from './actionsStore'

interface Props {
  view: ViewState
}

interface Position {
  top: number
  right: number
  maxWidth: number
  maxHeight: number
}

interface PopoverProps {
  actions: ExtensionAction[]
  extensions: ViewState['extensions']
  tabId: number | null
  partition: string
  activeIndex: number
  position: Position
  menuId: string
  menuRef: RefObject<HTMLDivElement | null>
  itemRefs: RefObject<(HTMLButtonElement | null)[]>
  optionRefs: RefObject<(HTMLButtonElement | null)[]>
  onSelect: (action: ExtensionAction) => void
  onContextMenu: (event: ReactMouseEvent<HTMLButtonElement>, action: ExtensionAction) => void
  onOpenOptions: (action: ExtensionAction) => void
  onKeyDown: (event: ReactKeyboardEvent<HTMLDivElement>) => void
}

interface ItemProps {
  action: ExtensionAction
  extensions: ViewState['extensions']
  tabId: number | null
  partition: string
  active: boolean
  itemRef: (node: HTMLButtonElement | null) => void
  onSelect: (action: ExtensionAction) => void
  onContextMenu: (event: ReactMouseEvent<HTMLButtonElement>, action: ExtensionAction) => void
}

function letterFor(name: string): string {
  let first = name.trim().charAt(0)
  if (!first) {
    first = '?'
  }
  return first.toUpperCase()
}

function ExtensionsMenuItem({
  action,
  extensions,
  tabId,
  partition,
  active,
  itemRef,
  onSelect,
  onContextMenu
}: ItemProps) {
  const [failedIcon, setFailedIcon] = useState<string | null>(null)
  const resolved = resolveActionForTab(action, tabId)
  const name = extensionActionName(action, extensions)
  const iconUrl = actionIconUrl(action.id, tabId ?? -1, partition, resolved.iconModified)
  let tabIndex = -1
  if (active) {
    tabIndex = 0
  }
  let iconNode: ReactNode
  if (failedIcon === iconUrl) {
    iconNode = (
      <span className="extensions-menu-letter" aria-hidden="true">
        {letterFor(name)}
      </span>
    )
  } else {
    iconNode = (
      <img
        className="extensions-menu-icon-image"
        src={iconUrl}
        alt=""
        onError={() => setFailedIcon(iconUrl)}
      />
    )
  }
  let badgeNode: ReactNode = null
  if (resolved.text) {
    let badgeStyle: CSSProperties | undefined
    if (resolved.color) {
      badgeStyle = { background: resolved.color }
    }
    badgeNode = (
      <span className="extensions-menu-badge" style={badgeStyle}>
        {resolved.text}
      </span>
    )
  }
  let tooltip = name
  if (resolved.title) {
    tooltip = resolved.title
  }
  return (
    <button
      ref={itemRef}
      type="button"
      role="menuitem"
      className="extensions-menu-item"
      tabIndex={tabIndex}
      title={tooltip}
      onClick={() => onSelect(action)}
      onContextMenu={(event) => onContextMenu(event, action)}
    >
      <span className="extensions-menu-icon">{iconNode}</span>
      <span className="extensions-menu-name">{name}</span>
      {badgeNode}
    </button>
  )
}

function ExtensionsPopover({
  actions,
  extensions,
  tabId,
  partition,
  activeIndex,
  position,
  menuId,
  menuRef,
  itemRefs,
  optionRefs,
  onSelect,
  onContextMenu,
  onOpenOptions,
  onKeyDown
}: PopoverProps) {
  return (
    <div
      ref={menuRef}
      id={menuId}
      className="extensions-menu"
      role="menu"
      aria-label={t('Extensions')}
      style={{
        top: position.top,
        right: position.right,
        maxWidth: position.maxWidth,
        maxHeight: position.maxHeight
      }}
      onKeyDown={onKeyDown}
    >
      {actions.map((action, index) => {
        let active = false
        if (index === activeIndex) {
          active = true
        }
        const extension = extensions.find((item) => item.id === action.id)
        const hasOptions = extension?.hasOptions === true
        const name = extensionActionName(action, extensions)
        let optionsNode: ReactNode = null
        if (hasOptions) {
          optionsNode = (
            <button
              ref={(node) => {
                optionRefs.current[index] = node
              }}
              type="button"
              role="menuitem"
              className="extensions-menu-options"
              tabIndex={-1}
              title={t('Settings for {name}', { name })}
              aria-label={t('Settings for {name}', { name })}
              onClick={() => onOpenOptions(action)}
            >
              <Icon name="settings" size={14} />
            </button>
          )
        }
        return (
          <div key={action.id} className="extensions-menu-row">
            <ExtensionsMenuItem
              action={action}
              extensions={extensions}
              tabId={tabId}
              partition={partition}
              active={active}
              itemRef={(node) => {
                itemRefs.current[index] = node
              }}
              onSelect={onSelect}
              onContextMenu={onContextMenu}
            />
            {optionsNode}
          </div>
        )
      })}
    </div>
  )
}

function visibleProfileId(view: ViewState): string {
  const previewTabId = view.linkPreview?.previewTabId
  if (!previewTabId) {
    return view.activeProfileId
  }
  return view.tabs[previewTabId]?.record.profileId ?? view.activeProfileId
}

export function ExtensionsMenu({ view }: Props) {
  const activeProfileId = visibleProfileId(view)
  let partition: string | null = null
  if (activeProfileId) {
    partition = `persist:profile-${activeProfileId}`
  }
  const actions = useExtensionActions(partition)
  const orderedActions = useMemo(() => sortActionsByName(actions, view.extensions), [actions, view.extensions])
  const [open, setOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(0)
  const [position, setPosition] = useState<Position>({ top: 0, right: 0, maxWidth: 0, maxHeight: 0 })
  const buttonRef = useRef<HTMLButtonElement | null>(null)
  const menuRef = useRef<HTMLDivElement | null>(null)
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([])
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([])
  const menuId = useId()

  useEffect(() => {
    setOpen(false)
  }, [activeProfileId])

  const opensMenu = orderedActions.length > 0 && Boolean(view.activeWebContentsId)

  useEffect(() => {
    if (!opensMenu) {
      setOpen(false)
      return
    }
    if (activeIndex >= orderedActions.length) {
      setActiveIndex(orderedActions.length - 1)
    }
  }, [opensMenu, orderedActions.length, activeIndex])

  useEffect(() => {
    if (!open) {
      return
    }
    const focusTarget = itemRefs.current[activeIndex]
    if (focusTarget) {
      focusTarget.focus()
    }
  }, [open, activeIndex])

  useEffect(() => {
    if (!open) {
      return
    }
    const handleMouseDown = (event: MouseEvent) => {
      const target = event.target
      if (!(target instanceof Node)) {
        return
      }
      if (buttonRef.current?.contains(target)) {
        return
      }
      if (menuRef.current?.contains(target)) {
        return
      }
      setOpen(false)
    }
    const handleWindowBlur = () => {
      setOpen(false)
    }
    window.addEventListener('mousedown', handleMouseDown)
    window.addEventListener('blur', handleWindowBlur)
    return () => {
      window.removeEventListener('mousedown', handleMouseDown)
      window.removeEventListener('blur', handleWindowBlur)
    }
  }, [open])

  if (!partition || !activeProfileId) {
    return null
  }

  const activateAction = (
    action: ExtensionAction,
    eventType: 'click' | 'contextmenu',
    anchorRect: DOMRect
  ) => {
    const tabId = view.activeWebContentsId
    if (!tabId) {
      return
    }
    setOpen(false)
    const details: BrowserActionActivateDetails = {
      eventType,
      extensionId: action.id,
      tabId,
      anchorRect: {
        x: anchorRect.left,
        y: anchorRect.top,
        width: anchorRect.width,
        height: anchorRect.height
      }
    }
    if (eventType === 'click') {
      details.alignment = 'bottom right'
    }
    void window.browserAction.activate(partition, details).catch(() => {})
  }

  const selectAction = (action: ExtensionAction) => {
    const rect = buttonRef.current?.getBoundingClientRect()
    if (!rect) {
      return
    }
    activateAction(action, 'click', rect)
  }

  const contextMenuAction = (event: ReactMouseEvent<HTMLButtonElement>, action: ExtensionAction) => {
    event.preventDefault()
    const rect = event.currentTarget.getBoundingClientRect()
    activateAction(action, 'contextmenu', rect)
  }

  const openOptions = (action: ExtensionAction) => {
    setOpen(false)
    void window.pola.invoke('extensions.openOptions', {
      extensionId: action.id,
      profileId: activeProfileId
    })
  }

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      setOpen(false)
      buttonRef.current?.focus()
      return
    }
    if (event.key === 'Tab') {
      setOpen(false)
      return
    }
    if (orderedActions.length === 0) {
      return
    }
    const activeOption = optionRefs.current[activeIndex]
    if (event.key === 'ArrowRight' && activeOption && event.target !== activeOption) {
      event.preventDefault()
      activeOption.focus()
      return
    }
    if (event.key === 'ArrowLeft' && activeOption && event.target === activeOption) {
      event.preventDefault()
      itemRefs.current[activeIndex]?.focus()
      return
    }
    let nextIndex = activeIndex
    if (event.key === 'ArrowDown') {
      nextIndex = (activeIndex + 1) % orderedActions.length
    } else if (event.key === 'ArrowUp') {
      nextIndex = (activeIndex - 1 + orderedActions.length) % orderedActions.length
    } else if (event.key === 'Home') {
      nextIndex = 0
    } else if (event.key === 'End') {
      nextIndex = orderedActions.length - 1
    } else {
      return
    }
    event.preventDefault()
    setActiveIndex(nextIndex)
  }

  const toggleMenu = () => {
    if (!opensMenu) {
      setOpen(false)
      void window.pola.invoke('shell.openSettings', { section: 'extensions' })
      return
    }
    if (open) {
      setOpen(false)
      return
    }
    const rect = buttonRef.current?.getBoundingClientRect()
    if (!rect) {
      return
    }
    const sidebarLeft = buttonRef.current?.closest('.sidebar')?.getBoundingClientRect().left ?? 0
    setPosition({
      top: rect.bottom + 4,
      right: window.innerWidth - rect.right,
      maxWidth: Math.max(0, rect.right - sidebarLeft - 10),
      maxHeight: Math.max(0, window.innerHeight - rect.bottom - 4 - 10)
    })
    setActiveIndex(0)
    setOpen(true)
  }

  let controls: string | undefined
  let hasPopup: 'menu' | undefined = undefined
  if (opensMenu) {
    hasPopup = 'menu'
    if (open) {
      controls = menuId
    }
  }
  let popoverNode: ReactNode = null
  if (open) {
    popoverNode = createPortal(
      <ExtensionsPopover
        actions={orderedActions}
        extensions={view.extensions}
        tabId={view.activeWebContentsId}
        partition={partition}
        activeIndex={activeIndex}
        position={position}
        menuId={menuId}
        menuRef={menuRef}
        itemRefs={itemRefs}
        optionRefs={optionRefs}
        onSelect={selectAction}
        onContextMenu={contextMenuAction}
        onOpenOptions={openOptions}
        onKeyDown={handleKeyDown}
      />,
      document.body
    )
  }

  return (
    <>
      <IconButton
        ref={buttonRef}
        icon="extensions"
        label={t('Extensions')}
        title={t('Extensions')}
        active={open}
        className="nav-extensions-toggle"
        expanded={open}
        hasPopup={hasPopup}
        controls={controls}
        onClick={toggleMenu}
      />
      {popoverNode}
    </>
  )
}
