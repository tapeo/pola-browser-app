import { type CSSProperties, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  MAX_NEW_TAB_PANEL_HEIGHT,
  NEW_TAB_PANEL_HEIGHT,
  NEW_TAB_SHADOW_FADE,
  NEW_TAB_SHADOW_INSET
} from '@/shared/common/constants'
import { isPrivateProfileId, PRIVATE_PROFILE_ID } from '@/shared/common/profiles'
import { hasAllowedScheme, looksLikeHost, looksLikeLocalhost, resolveAddress, resolveInput, siteKey, toSearchUrl } from '@/shared/common/url'
import type { TabView, UiEvent, ViewState } from '@/shared/common/types'
import { invoke, useUiEvents } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { Keycap } from '@/shared/renderer/ui/components'
import { Icon } from '@/shared/renderer/ui/Icon'
import {
  SuggestionList,
  moveSuggestionSelection,
  useSuggestionSelection,
  useSuggestions
} from '@/features/suggestions/renderer'
import type { SuggestionItem } from '@/features/suggestions/shared/types'
import { clearDraggingTabLocal, prepareTabDrag, setDraggingTab, useDraggingTab } from '@/features/spaces/renderer'
import { openTabSuggestions } from './openTabs'
import { suggestionText } from './suggestionText'

interface Props {
  view: ViewState
}

const OVERLAY_STYLE = {
  padding: `${NEW_TAB_SHADOW_INSET.top}px ${NEW_TAB_SHADOW_INSET.right}px ${NEW_TAB_SHADOW_INSET.bottom}px ${NEW_TAB_SHADOW_INSET.left}px`,
  '--overlay-fade': `${NEW_TAB_SHADOW_FADE}px`
} as CSSProperties

const PANEL_STYLE: CSSProperties = {
  maxHeight: MAX_NEW_TAB_PANEL_HEIGHT
}

function kindOfInput(text: string): 'url' | 'search' {
  if (hasAllowedScheme(text) || looksLikeLocalhost(text) || looksLikeHost(text)) {
    return 'url'
  }
  return 'search'
}

export function NewTabPanel({ view }: Props) {
  const activeSpace = view.spaces.find((space) => space.id === view.activeSpaceId)
  const defaultProfileId = activeSpace ? activeSpace.defaultProfileId : view.profiles[0]?.id ?? ''
  const previewTabId = view.linkPreview?.previewTabId ?? null
  const activeTab = previewTabId ? view.tabs[previewTabId] : view.activeTabId ? view.tabs[view.activeTabId] : null
  const activeRecord = activeTab ? activeTab.record : null
  const editing = view.newTab.mode === 'edit'
  const pinnedMode = view.newTab.mode === 'pinned'
  const editingPrivate = Boolean(activeRecord && isPrivateProfileId(activeRecord.profileId))
  let privateMode = view.newTab.private
  if (editing) {
    privateMode = editingPrivate
  }
  if (pinnedMode) {
    privateMode = false
  }
  let pinnedTab: TabView | null = null
  if (pinnedMode && view.newTab.tabId) {
    pinnedTab = view.tabs[view.newTab.tabId] ?? null
  }
  const [error, setError] = useState('')
  const [value, setValue] = useState('')
  const [dirty, setDirty] = useState(false)
  const [profileId, setProfileId] = useState(defaultProfileId)
  const [menuOpen, setMenuOpen] = useState(false)
  const [chosenByUser, setChosenByUser] = useState(false)
  const inputRef = useRef<HTMLInputElement | null>(null)
  const panelRef = useRef<HTMLDivElement | null>(null)
  const lastOpenKeyRef = useRef('')
  const pendingSelectRef = useRef(0)
  const newTabOpenRef = useRef(view.newTab.open)
  const wasTabDraggingRef = useRef(false)
  const draggingTab = useDraggingTab()

  const focusInput = (select = false) => {
    requestAnimationFrame(() => {
      const input = inputRef.current
      if (!input) {
        return
      }
      if (!select && document.activeElement === input) {
        return
      }
      input.focus()
      if (select) {
        input.select()
      }
    })
  }

  useUiEvents((event: UiEvent) => {
    if (event.type === 'tab-drag' && event.active === false) {
      clearDraggingTabLocal()
      return
    }
    if (event.type === 'new-tab-focus') {
      focusInput()
      return
    }
    if (event.type === 'new-tab-profile' && typeof event.profileId === 'string') {
      setProfileId(event.profileId)
      setChosenByUser(true)
      focusInput()
      return
    }
    if (event.type === 'profile-menu-closed') {
      setMenuOpen(false)
      focusInput()
    }
  })

  useEffect(() => {
    newTabOpenRef.current = view.newTab.open
  }, [view.newTab.open])

  useEffect(() => {
    if (draggingTab !== null) {
      wasTabDraggingRef.current = true
      return undefined
    }
    if (!wasTabDraggingRef.current) {
      return undefined
    }
    wasTabDraggingRef.current = false
    const timer = window.setTimeout(() => {
      if (newTabOpenRef.current) {
        focusInput()
      }
    }, 120)
    return () => {
      window.clearTimeout(timer)
    }
  }, [draggingTab])

  // A layout effect: text typed once the panel is on screen must not be cleared afterwards.
  useLayoutEffect(() => {
    if (!view.newTab.open) {
      lastOpenKeyRef.current = ''
      pendingSelectRef.current = 0
      setValue('')
      setError('')
      setDirty(false)
      setChosenByUser(false)
      return
    }
    const openKey = `${view.newTab.requestId}:${view.newTab.mode}:${view.newTab.url}:${view.newTab.tabId ?? ''}`
    if (openKey === lastOpenKeyRef.current) {
      return
    }
    // On a fresh opening the field is already empty, and may hold what was just typed.
    const keepTyped = lastOpenKeyRef.current === '' && view.newTab.mode === 'new'
    lastOpenKeyRef.current = openKey
    setError('')
    let nextValue = ''
    let nextProfileId = defaultProfileId
    if (view.newTab.mode === 'edit' || view.newTab.mode === 'pinned') {
      nextValue = view.newTab.url
    }
    if (view.newTab.mode === 'edit' && activeRecord) {
      nextProfileId = activeRecord.profileId
    }
    if (!keepTyped) {
      setValue(nextValue)
      setDirty(false)
    }
    setProfileId(nextProfileId)
    setChosenByUser(false)
    if (view.newTab.mode === 'edit' || view.newTab.mode === 'pinned') {
      pendingSelectRef.current = view.newTab.requestId
      const requestId = view.newTab.requestId
      const selectWhenApplied = () => {
        if (pendingSelectRef.current !== requestId) {
          return
        }
        const input = inputRef.current
        if (!input) {
          return
        }
        if (input.value !== nextValue) {
          requestAnimationFrame(selectWhenApplied)
          return
        }
        input.focus()
        input.select()
      }
      requestAnimationFrame(selectWhenApplied)
      return
    }
    // Selecting typed text would let the next key replace it.
    focusInput(!keepTyped)
  }, [view.newTab.open, view.newTab.mode, view.newTab.url, view.newTab.requestId, view.newTab.tabId, defaultProfileId, activeRecord])

  let suggestionProfileId = profileId
  if (editing && activeRecord) {
    suggestionProfileId = activeRecord.profileId
  } else if (pinnedTab) {
    suggestionProfileId = pinnedTab.record.profileId
  }
  const suggestionsAllowed = view.settings.suggestionsEnabled !== false && !privateMode
  const suggestionsEnabled =
    view.newTab.open &&
    !menuOpen &&
    dirty &&
    value.trim().length > 0 &&
    suggestionsAllowed &&
    !isPrivateProfileId(suggestionProfileId)
  const items = useSuggestions({
    enabled: suggestionsEnabled,
    text: value,
    profileId: suggestionProfileId,
    visitsOnly: pinnedMode
  })
  const { selectedIndex, setSelectedIndex } = useSuggestionSelection(items)
  const showSuggestions = suggestionsEnabled && items.length > 0
  const tabItems = items.filter((item) => item.kind === 'tab')
  const otherItems = items.filter((item) => item.kind !== 'tab')
  let suggestionSections:
    | { key: string; label?: string; items: SuggestionItem[] }[]
    | undefined
  if (tabItems.length > 0) {
    suggestionSections = [{ key: 'sidebar', label: t('Sidebar'), items: tabItems }]
    if (otherItems.length > 0) {
      suggestionSections.push({ key: 'suggestions', label: t('Suggestions'), items: otherItems })
    }
  }
  const openTabs = openTabSuggestions({
    spaces: view.spaces,
    tabs: view.tabs,
    placements: view.placements,
    activeSpaceId: view.activeSpaceId,
    activeTabId: view.activeTabId,
    suggestionsEnabled: suggestionsAllowed
  })
  const showOpenTabs =
    view.newTab.open &&
    !editing &&
    !pinnedMode &&
    !menuOpen &&
    suggestionsAllowed &&
    !privateMode &&
    value.trim().length === 0 &&
    openTabs.length > 0
  const [openTabIndex, setOpenTabIndex] = useState(-1)

  useEffect(() => {
    setOpenTabIndex(-1)
  }, [showOpenTabs, view.newTab.requestId])

  useEffect(() => {
    const node = panelRef.current
    if (!view.newTab.open || !node) {
      return
    }
    let lastSent = NEW_TAB_PANEL_HEIGHT
    const report = () => {
      const height = Math.min(
        MAX_NEW_TAB_PANEL_HEIGHT,
        Math.max(NEW_TAB_PANEL_HEIGHT, Math.ceil(node.getBoundingClientRect().height))
      )
      if (height === lastSent) {
        return
      }
      lastSent = height
      void invoke('navigation.setNewTabHeight', { height })
    }
    const observer = new ResizeObserver(report)
    observer.observe(node)
    report()
    return () => {
      observer.disconnect()
    }
  }, [view.newTab.open])

  let shownProfileId = profileId
  if (!editing && !pinnedMode && !chosenByUser && !privateMode && !isPrivateProfileId(profileId)) {
    const typedUrl = resolveInput(value, view.settings.searchEngine, view.settings.customSearchUrl)
    if (typedUrl) {
      shownProfileId = view.siteProfiles[siteKey(typedUrl)] ?? profileId
    }
  }
  const profile = useMemo(() => {
    return view.profiles.find((item) => item.id === shownProfileId) ?? null
  }, [shownProfileId, view.profiles])
  const privateSelected = privateMode || isPrivateProfileId(profileId)
  let emoji = '🏠'
  let name = t('Profile')
  if (profile) {
    emoji = profile.emoji
    name = profile.name
  }
  if (privateSelected) {
    name = t('Private')
  }

  const togglePrivate = () => {
    if (editing || pinnedMode) {
      return
    }
    void invoke('navigation.setNewTabPrivate', { private: !privateSelected })
  }

  const openProfileMenu = () => {
    if (privateSelected) {
      return
    }
    setMenuOpen(true)
    void invoke('navigation.profileMenu', {
      mode: 'new',
      profileId: shownProfileId,
      tabId: null
    })
  }

  const close = () => {
    void invoke('navigation.closeNewTab', {})
  }

  const endTabDrag = () => {
    setDraggingTab(null)
  }

  const savePinnedUrl = async (rawUrl: string) => {
    const tabId = view.newTab.tabId
    if (!tabId) {
      return
    }
    const address = resolveAddress(rawUrl)
    if (!address) {
      setError(t('Enter a valid address'))
      return
    }
    const result = await invoke('tabs.setPinnedUrl', { tabId, url: address })
    if (!result.ok || result.result !== true) {
      setError(t('Enter a valid address'))
      return
    }
    close()
  }

  const go = async (url: string, rawInput: string, inputKind: 'url' | 'search') => {
    if (pinnedMode) {
      await savePinnedUrl(url)
      return
    }
    if (editing) {
      await invoke('navigation.navigate', { url, rawInput, inputKind })
      return
    }
    let targetProfileId = profileId
    if (privateSelected) {
      targetProfileId = PRIVATE_PROFILE_ID
    }
    await invoke('navigation.openInSpace', {
      url,
      profileId: targetProfileId,
      keepProfile: chosenByUser,
      background: false,
      rawInput,
      inputKind
    })
  }

  const submit = async () => {
    const text = value.trim()
    if (!text) {
      return
    }
    if (pinnedMode) {
      await savePinnedUrl(text)
      return
    }
    const url = resolveInput(text, view.settings.searchEngine, view.settings.customSearchUrl)
    if (!url) {
      return
    }
    await go(url, text, kindOfInput(text))
  }

  const choose = (item: SuggestionItem) => {
    if (item.kind === 'tab') {
      if (item.tabId === view.activeTabId) {
        close()
        return
      }
      void invoke('tabs.activate', { tabId: item.tabId })
      return
    }
    if (item.kind === 'query') {
      const url = toSearchUrl(item.query, view.settings.searchEngine, view.settings.customSearchUrl)
      void go(url, item.query, 'search')
      return
    }
    void go(item.url, item.url, 'url')
  }

  const listVisible = showOpenTabs || showSuggestions
  let activeItems = items
  let activeListId = 'new-tab-suggestions'
  let activeSelectedIndex = selectedIndex
  if (showOpenTabs) {
    activeItems = openTabs
    activeListId = 'new-tab-open-tabs'
    if (openTabIndex < 0) {
      activeSelectedIndex = -1
    } else if (openTabIndex >= openTabs.length) {
      activeSelectedIndex = openTabs.length - 1
    } else {
      activeSelectedIndex = openTabIndex
    }
  }
  const setActiveSelection = (index: number) => {
    if (showOpenTabs) {
      setOpenTabIndex(index)
    } else {
      setSelectedIndex(index)
    }
  }
  let controlsId: string | undefined
  let activeDescendant: string | undefined
  if (listVisible) {
    controlsId = activeListId
    if (activeSelectedIndex >= 0) {
      activeDescendant = `${activeListId}-option-${activeSelectedIndex}`
    }
  }

  let panelClass = 'new-tab-panel'
  if (view.newTab.open) {
    panelClass += ' is-open'
  }
  if (privateSelected) {
    panelClass += ' private-panel'
  }
  let badgeClass = 'new-tab-badge'
  let badgeIcon: 'private' | 'plus' = 'plus'
  let badgeLabel = t('New tab')
  if (privateSelected) {
    badgeClass += ' private'
    badgeIcon = 'private'
    badgeLabel = t('Private tab')
  }
  const profileRowLabel = t('Open in')
  const profileChipClass = 'ui-chip new-tab-profile-chip'
  let privateToggleClass = 'ui-chip new-tab-private-toggle'
  if (privateSelected) {
    privateToggleClass += ' active'
  }
  let openHintClass = 'new-tab-hint'
  if (value.trim().length > 0) {
    openHintClass += ' ready'
  }
  let hintLabel = t('Open')
  if (editing) {
    hintLabel = t('Go')
  }
  if (pinnedMode) {
    hintLabel = t('Save')
  }
  let selectedItem: SuggestionItem | undefined
  if (listVisible && activeSelectedIndex >= 0) {
    selectedItem = activeItems[activeSelectedIndex]
  }
  if (selectedItem && selectedItem.kind === 'tab') {
    hintLabel = t('Switch')
  }
  let panelLabel = t('New tab')
  let inputLabel = t('New tab address')
  let placeholder = t('Search or enter address')
  if (editing) {
    panelLabel = t('Edit address')
    inputLabel = t('Edit address')
  }
  if (pinnedMode) {
    panelLabel = t('Edit pinned URL')
    inputLabel = t('Edit pinned URL')
    placeholder = t('Enter an address')
  }
  if (privateSelected) {
    panelLabel = t('New private tab')
    inputLabel = t('Private tab address')
    placeholder = t('Search in private browsing')
  }
  let footerClass = 'new-tab-footer'
  if (editing || pinnedMode) {
    footerClass += ' is-edit'
  }

  return (
    <div
      className="new-tab-overlay ui-overlay-fade"
      style={OVERLAY_STYLE}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          close()
        }
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.preventDefault()
          close()
        }
      }}
    >
      <div
        ref={panelRef}
        className={panelClass}
        style={PANEL_STYLE}
        data-part="newtab-panel"
        role="dialog"
        aria-modal="true"
        aria-label={panelLabel}
      >
        <div className="new-tab-input-row">
          <span className="new-tab-leading-icon">
            <Icon name="search" size={16} />
          </span>
          <input
            ref={inputRef}
            className="new-tab-input"
            aria-label={inputLabel}
            aria-invalid={error.length > 0}
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={listVisible}
            aria-controls={controlsId}
            aria-activedescendant={activeDescendant}
            spellCheck={false}
            placeholder={placeholder}
            value={value}
            onChange={(event) => {
              setDirty(true)
              setValue(event.target.value)
              setError('')
            }}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown' && listVisible) {
                event.preventDefault()
                setActiveSelection(moveSuggestionSelection(activeSelectedIndex, activeItems.length, 1))
                return
              }
              if (event.key === 'ArrowUp' && listVisible) {
                event.preventDefault()
                setActiveSelection(moveSuggestionSelection(activeSelectedIndex, activeItems.length, -1))
                return
              }
              const plainTab =
                event.key === 'Tab' && !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey
              if (plainTab) {
                if (selectedItem) {
                  const text = suggestionText(selectedItem)
                  if (text) {
                    event.preventDefault()
                    setActiveSelection(-1)
                    setDirty(true)
                    setValue(text)
                    setError('')
                  }
                }
                return
              }
              if (event.key === 'Enter') {
                event.preventDefault()
                if (listVisible && activeSelectedIndex >= 0 && activeItems[activeSelectedIndex]) {
                  choose(activeItems[activeSelectedIndex])
                  return
                }
                void submit()
              }
            }}
          />
          {!editing && !pinnedMode && value.length === 0 ? (
            <span className={badgeClass} aria-hidden="true">
              <Icon name={badgeIcon} size={11} />
              <span>{badgeLabel}</span>
            </span>
          ) : null}
        </div>
        {error ? (
          <div className="new-tab-error" role="alert">
            {error}
          </div>
        ) : null}
        {showOpenTabs ? (
          <div className="new-tab-open-tabs">
            <div id="new-tab-open-tabs-label" className="new-tab-open-tabs-label">
              {t('Sidebar')}
            </div>
            <SuggestionList
              id="new-tab-open-tabs"
              labelledBy="new-tab-open-tabs-label"
              variant="panel"
              items={openTabs}
              selectedIndex={activeSelectedIndex}
              onHover={setOpenTabIndex}
              onSelect={choose}
              draggingTabId={draggingTab}
              onTabDragPrepare={prepareTabDrag}
              onTabDragStart={setDraggingTab}
              onTabDragEnd={endTabDrag}
            />
          </div>
        ) : null}
        {showSuggestions ? (
          <SuggestionList
            id="new-tab-suggestions"
            variant="panel"
            items={suggestionSections ? undefined : items}
            sections={suggestionSections}
            selectedIndex={activeSelectedIndex}
            onHover={setSelectedIndex}
            onSelect={choose}
            draggingTabId={draggingTab}
            onTabDragPrepare={prepareTabDrag}
            onTabDragStart={setDraggingTab}
            onTabDragEnd={endTabDrag}
          />
        ) : null}
        <div className={footerClass}>
          {editing || pinnedMode ? null : (
            <div className="new-tab-profile-row">
              {privateSelected ? (
                <span className="new-tab-private-note">
                  {t('Cleared when the last private tab closes')}
                </span>
              ) : (
                <>
                  <span className="new-tab-profile-label">{profileRowLabel}</span>
                  <button
                    type="button"
                    className={profileChipClass}
                    data-testid="new-tab-profile-chip"
                    aria-label={t('Profile for new tab')}
                    title={t('Profile for new tab')}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={openProfileMenu}
                  >
                    <span className="new-tab-profile-emoji" aria-hidden="true">
                      {emoji}
                    </span>
                    <span className="new-tab-profile-name">{name}</span>
                    <Icon name="chevronDown" size={11} className="new-tab-profile-chevron" />
                  </button>
                </>
              )}
              <button
                type="button"
                className={privateToggleClass}
                data-testid="new-tab-private-toggle"
                aria-pressed={privateSelected}
                aria-label={t('Private mode')}
                title={t('Private browsing')}
                onMouseDown={(event) => event.preventDefault()}
                onClick={togglePrivate}
              >
                <span className="new-tab-private-toggle-icon" aria-hidden="true">
                  <Icon name="private" size={12} />
                </span>
                <span>{t('Private mode')}</span>
              </button>
            </div>
          )}
          <div className="new-tab-hints" aria-hidden="true">
            <span className={openHintClass}>
              <Keycap>↩</Keycap>
              <span>{hintLabel}</span>
            </span>
            <span className="new-tab-hint">
              <Keycap>esc</Keycap>
              <span>{t('Close')}</span>
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
