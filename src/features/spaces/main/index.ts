import { app, BrowserWindow, Menu, type MenuItemConstructorOptions } from 'electron'
import { t } from '@/shared/main/i18n'
import { z } from 'zod'
import { MAX_CLOSED_TABS, TOP_TABS_STRIP_HEIGHT } from '@/shared/common/constants'
import { isWebUrl, resolveAddress, siteKey } from '@/shared/common/url'
import { newId } from '@/shared/common/ids'
import { isProfileEmoji } from '@/shared/common/emoji'
import { isPrivateProfileId, nextEmoji, PRIVATE_PROFILE_ID } from '@/shared/common/profiles'
import type { Placement, Space, SpacesImport, TabKind, TabRecord } from '@/shared/common/types'
import type { FeatureContext } from '@/shared/main/feature'
import { showMessage } from '@/shared/main/dialogs'
import {
  endPrivateSession,
  getProfiles,
  getDefaultProfileId,
  getProfile,
  getSiteProfiles,
  setSiteProfile,
  siteProfileFor
} from '@/features/profiles/main'
import {
  focusWindowById,
  getCurrentWindowId,
  getLastFocusedWindow,
  getMainWindow,
  getPrimaryWindow,
  getWindowById,
  getWindowSlot,
  getWindows,
  isSharedWindowTabs,
  withWindow
} from '@/features/shell/main'
import { getCloneTabIdMap, getTabManager, getTabManagerForWindow, getTabsSlice, type ProfileRoute } from '@/features/tabs/main'
import {
  createDefaultSpaces,
  electActiveTab,
  insertPlacement,
  insertRootItem,
  movePlacement,
  moveSpace as moveSpaceInState,
  pickRecentTab,
  pinnedResetPatch,
  projectSpacesForPersistence,
  pushRecentTab,
  removePlacement,
  spacesSchema,
  visibleOrder,
  type SpacesSlice
} from './state'
import {
  deleteFolderInState,
  migrateSpacesSlice,
  moveFolder as moveFolderInState,
  normalizeFolderOrders,
  repairFolderTree
} from './folderState'
import { MAX_FOLDER_DEPTH, canMoveFolder, childFolders, folderDfs, folderDepth, folderPath } from '../shared/folderTree'
import { rootItems, type RootItem } from '../shared/rootOrder'
import { applyImport } from './import-plan'
import { registerPanelTabs } from './panelTabs'
import { getSavedWindow, saveWindowRecord } from '@/shared/main/windows-file'
import { setupTabDrop } from './tabDrop'
import {
  closeTabSpanel,
  nativeMenuClosed,
  nativeMenuOpened,
  openAllTabsPanel,
  setupTabSpanel,
  tabSpanelView
} from './tabSpanel'
import { buildTabMenuItems, type TabMenuItem } from './tabContextMenu'

interface ClosedTab {
  record: TabRecord
  placement: Placement
  closedAt: number
}

let ctxRef: FeatureContext | null = null
let tabPictureInPictureResolver: ((tabId: string) => boolean) | null = null

export function setTabPictureInPictureResolver(resolver: (tabId: string) => boolean): void {
  tabPictureInPictureResolver = resolver
}
type SpacesHandle = {
  get(): SpacesSlice
  update(mutate: (draft: SpacesSlice) => void): void
}

const handlesByWindow = new Map<number, SpacesHandle>()
const windowActiveByWindow = new Map<number, { activeSpaceId: string; activeTabIdBySpace: Record<string, string | null> }>()
let primarySpacesHandle: SpacesHandle | null = null
let sharedSpacesMode: boolean | null = null
const lastEmittedActiveByWindow = new Map<number, string | null>()
const closedStacksByWindow = new Map<number, ClosedTab[]>()
const recentByWindow = new Map<number, string[]>()
const MAX_RECENT_TABS = 50

function closedStack(): ClosedTab[] {
  const id = getCurrentWindowId()
  let stack = closedStacksByWindow.get(id)
  if (!stack) {
    stack = []
    closedStacksByWindow.set(id, stack)
  }
  return stack
}

function recentTabIds(): string[] {
  const id = getCurrentWindowId()
  let list = recentByWindow.get(id)
  if (!list) {
    list = []
    recentByWindow.set(id, list)
  }
  return list
}

function setRecentTabIds(next: string[]): void {
  recentByWindow.set(getCurrentWindowId(), next)
}

function currentSpacesHandle(): SpacesHandle | null {
  return handlesByWindow.get(getCurrentWindowId()) ?? null
}

function makeSecondarySpacesHandle(ctx: FeatureContext, slot: string, initial: SpacesSlice): SpacesHandle {
  const data: SpacesSlice = initial
  return {
    get: () => data,
    update: (mutate) => {
      mutate(data)
      saveWindowRecord(slot, { spaces: projectSpacesForPersistence(structuredClone(data)) })
      ctx.ui.notify()
    }
  }
}

function emitActiveForWindow(windowId: number): void {
  withWindow(windowId, () => {
    const next = getActiveTabId()
    if (lastEmittedActiveByWindow.get(windowId) === next) {
      return
    }
    lastEmittedActiveByWindow.set(windowId, next)
    if (next !== null) {
      setRecentTabIds(pushRecentTab(recentTabIds(), next, MAX_RECENT_TABS))
    }
    ctxRef?.events.emit('active-tab-changed', { tabId: next, windowId })
  })
}

function isSharedSpaces(): boolean {
  if (sharedSpacesMode === null) {
    sharedSpacesMode = isSharedWindowTabs()
  }
  return sharedSpacesMode
}

function windowOverlay(windowId: number): { activeSpaceId: string; activeTabIdBySpace: Record<string, string | null> } {
  let state = windowActiveByWindow.get(windowId)
  if (!state) {
    const base = primarySpacesHandle?.get() ?? createDefaultSpaces()
    state = {
      activeSpaceId: base.activeSpaceId,
      activeTabIdBySpace: { ...base.activeTabIdBySpace }
    }
    windowActiveByWindow.set(windowId, state)
  }
  return state
}

function managerForWindowOrCurrent(windowId: number) {
  return getTabManagerForWindow(windowId) ?? getTabManagerForWindow(getCurrentWindowId()) ?? getTabManager()
}

function isActiveInAnotherWindow(tabId: string, windowId: number): boolean {
  const manager = managerForWindowOrCurrent(windowId)
  const showing = manager.getWindowIdShowingTab(tabId)
  if (showing !== null && showing !== windowId) {
    return true
  }
  for (const [otherWindowId, state] of windowActiveByWindow) {
    if (otherWindowId === windowId) {
      continue
    }
    if (!getWindowById(otherWindowId)) {
      continue
    }
    for (const activeId of Object.values(state.activeTabIdBySpace)) {
      if (activeId === tabId) {
        return true
      }
    }
  }
  return false
}

function electActiveForWindow(
  base: SpacesSlice,
  spaceId: string,
  excludeTabId: string | null,
  windowId: number
): string | null {
  const manager = managerForWindowOrCurrent(windowId)
  const docked = manager.getDockedTabIdForWindow(windowId)
  return electActiveTab(
    base,
    getTabsSlice().tabs,
    spaceId,
    excludeTabId,
    docked,
    (tabId) => manager.getRuntime(tabId).loaded && !isActiveInAnotherWindow(tabId, windowId)
  )
}

function reconcileSharedWindows(sourceWindowId: number): void {
  const base = primarySpacesHandle?.get()
  if (!base) {
    return
  }
  const spaceIds = base.spaces.map((space) => space.id)
  const spaceIdSet = new Set(spaceIds)
  const fallbackSpaceId = spaceIds[0] ?? ''
  const tabExists = (tabId: string): boolean => Boolean(base.placements[tabId])
  const validForSpace = (tabId: string, spaceId: string): boolean => {
    const placement = base.placements[tabId]
    if (!placement) {
      return false
    }
    return placement.kind === 'essential' || placement.spaceId === spaceId
  }
  const orderedWindows: number[] = []
  if (windowActiveByWindow.has(sourceWindowId)) {
    orderedWindows.push(sourceWindowId)
  }
  for (const windowId of windowActiveByWindow.keys()) {
    if (windowId !== sourceWindowId) {
      orderedWindows.push(windowId)
    }
  }
  for (const windowId of orderedWindows) {
    const state = windowActiveByWindow.get(windowId)
    if (!state) {
      continue
    }
    if (!getWindowById(windowId)) {
      windowActiveByWindow.delete(windowId)
      continue
    }
    if (!spaceIdSet.has(state.activeSpaceId)) {
      state.activeSpaceId = fallbackSpaceId
    }
    for (const key of Object.keys(state.activeTabIdBySpace)) {
      if (!spaceIdSet.has(key)) {
        delete state.activeTabIdBySpace[key]
      }
    }
    for (const spaceId of spaceIds) {
      if (!(spaceId in state.activeTabIdBySpace)) {
        state.activeTabIdBySpace[spaceId] = null
        continue
      }
      const active = state.activeTabIdBySpace[spaceId]
      if (!active) {
        continue
      }
      if (!tabExists(active) || !validForSpace(active, spaceId)) {
        state.activeTabIdBySpace[spaceId] = electActiveForWindow(base, spaceId, active, windowId)
      }
    }
  }
  const claimed = new Set<string>()
  for (const windowId of orderedWindows) {
    const state = windowActiveByWindow.get(windowId)
    if (!state) {
      continue
    }
    for (const spaceId of spaceIds) {
      const active = state.activeTabIdBySpace[spaceId]
      if (!active) {
        continue
      }
      if (claimed.has(active) || !validForSpace(active, spaceId)) {
        state.activeTabIdBySpace[spaceId] = electActiveForWindow(base, spaceId, active, windowId)
        const replacement = state.activeTabIdBySpace[spaceId]
        if (replacement) {
          claimed.add(replacement)
        }
        continue
      }
      claimed.add(active)
    }
  }
}

function emitAllSharedWindows(): void {
  for (const windowId of [...windowActiveByWindow.keys()]) {
    if (!getWindowById(windowId)) {
      continue
    }
    emitActiveForWindow(windowId)
  }
}

function clearTabFromOtherWindows(tabId: string): void {
  if (!isSharedSpaces()) {
    return
  }
  const base = primarySpacesHandle?.get()
  if (!base) {
    return
  }
  const currentWindowId = getCurrentWindowId()
  for (const [windowId, state] of [...windowActiveByWindow]) {
    if (windowId === currentWindowId) {
      continue
    }
    if (!getWindowById(windowId)) {
      windowActiveByWindow.delete(windowId)
      continue
    }
    let changed = false
    for (const [spaceId, activeId] of Object.entries(state.activeTabIdBySpace)) {
      if (activeId !== tabId) {
        continue
      }
      state.activeTabIdBySpace[spaceId] = electActiveForWindow(base, spaceId, tabId, windowId)
      changed = true
    }
    if (changed) {
      emitActiveForWindow(windowId)
    }
  }
}

function removeFromAllRecents(tabId: string): void {
  setRecentTabIds(recentTabIds().filter((id) => id !== tabId))
  for (const [windowId, list] of [...recentByWindow]) {
    if (windowId === getCurrentWindowId()) {
      continue
    }
    const next = list.filter((id) => id !== tabId)
    if (next.length !== list.length) {
      recentByWindow.set(windowId, next)
    }
  }
}

function electActiveForSlice(
  slice: SpacesSlice,
  spaceId: string,
  excludeTabId: string | null,
  windowId: number = getCurrentWindowId()
): string | null {
  return electActiveForWindow(slice, spaceId, excludeTabId, windowId)
}

export async function closePrivateSession(): Promise<boolean> {
  const privateTabIds = Object.entries(getTabsSlice().tabs)
    .filter(([, record]) => isPrivateProfileId(record.profileId))
    .map(([tabId]) => tabId)
  for (const tabId of privateTabIds) {
    closeTabInternal(tabId, false)
  }
  if (privateTabIds.length > 0) {
    for (const tabId of privateTabIds) {
      removeFromAllRecents(tabId)
    }
  }
  await endPrivateSession()
  ctxRef?.ui.notify()
  return privateTabIds.length > 0
}

export function getSpacesSlice(): SpacesSlice {
  const handle = currentSpacesHandle()
  if (!handle) {
    return createDefaultSpaces()
  }
  const base = handle.get()
  if (!isSharedSpaces() || handle !== primarySpacesHandle) {
    return base
  }
  const state = windowOverlay(getCurrentWindowId())
  return {
    ...base,
    activeSpaceId: state.activeSpaceId,
    activeTabIdBySpace: state.activeTabIdBySpace
  }
}

function sliceMutate(mutate: (draft: SpacesSlice) => void): void {
  const handle = currentSpacesHandle()
  if (!handle) {
    return
  }
  if (!isSharedSpaces() || handle !== primarySpacesHandle) {
    const before = JSON.stringify(handle.get())
    handle.update(mutate)
    if (JSON.stringify(handle.get()) !== before) {
      ctxRef?.ui.notify()
    }
    return
  }
  const windowId = getCurrentWindowId()
  const state = windowOverlay(windowId)
  const base = handle.get()
  const before = JSON.stringify({
    spaces: base.spaces,
    folders: base.folders,
    placements: base.placements,
    activeSpaceId: state.activeSpaceId,
    activeTabIdBySpace: state.activeTabIdBySpace
  })
  const draft: SpacesSlice = {
    ...base,
    activeSpaceId: state.activeSpaceId,
    activeTabIdBySpace: { ...state.activeTabIdBySpace }
  }
  mutate(draft)
  handle.update((target) => {
    target.spaces = draft.spaces
    target.folders = draft.folders
    target.placements = draft.placements
    target.activeSpaceId = draft.activeSpaceId
    target.activeTabIdBySpace = draft.activeTabIdBySpace
  })
  state.activeSpaceId = draft.activeSpaceId
  state.activeTabIdBySpace = draft.activeTabIdBySpace
  reconcileSharedWindows(windowId)
  const slot = getWindowSlot(windowId)
  if (slot && slot !== 'main') {
    saveWindowRecord(slot, { activeSpaceId: draft.activeSpaceId })
  }
  const after = JSON.stringify({
    spaces: draft.spaces,
    folders: draft.folders,
    placements: draft.placements,
    activeSpaceId: draft.activeSpaceId,
    activeTabIdBySpace: draft.activeTabIdBySpace
  })
  if (after !== before) {
    emitAllSharedWindows()
    ctxRef?.ui.notify()
  }
}

function currentSpaceId(): string {
  return getSpacesSlice().activeSpaceId
}

export function getActiveTabId(): string | null {
  const slice = getSpacesSlice()
  const spaceId = slice.activeSpaceId
  const candidate = slice.activeTabIdBySpace[spaceId]
  if (!candidate) {
    return null
  }
  const placement = slice.placements[candidate]
  if (!placement) {
    return null
  }
  if (placement.kind === 'essential' || placement.spaceId === spaceId) {
    return candidate
  }
  return null
}

function getActiveProfileId(): string {
  const tabId = getActiveTabId()
  const tabsSlice = getTabsSlice()
  if (tabId && tabsSlice.tabs[tabId]) {
    return tabsSlice.tabs[tabId].profileId
  }
  const slice = getSpacesSlice()
  const space = slice.spaces.find((item) => item.id === slice.activeSpaceId)
  if (space) {
    return space.defaultProfileId
  }
  return getDefaultProfileId()
}

function emitActive(): void {
  if (isSharedSpaces()) {
    emitAllSharedWindows()
    return
  }
  emitActiveForWindow(getCurrentWindowId())
}

function electActive(spaceId: string, excludeTabId: string | null): string | null {
  return electActiveForSlice(getSpacesSlice(), spaceId, excludeTabId)
}

function closeTabInternal(tabId: string, remember: boolean): void {
  const slice = getSpacesSlice()
  const record = getTabsSlice().tabs[tabId]
  const placement = slice.placements[tabId]
  if (!record) {
    return
  }
  const privateTab = isPrivateProfileId(record.profileId)
  if (remember && placement && !privateTab) {
    closedStack().push({
      record: { ...record },
      placement: { ...placement },
      closedAt: Date.now()
    })
    while (closedStack().length > MAX_CLOSED_TABS) {
      closedStack().shift()
    }
  }
  const manager = getTabManager()
  try {
    manager.removeRecord(tabId)
  } catch (error) {
    console.error('[pola] tab teardown failed', error)
  }
  const affectedSpaces: string[] = []
  if (placement) {
    sliceMutate((draft) => {
      removePlacement(draft, tabId)
      for (const [spaceId, activeId] of Object.entries(draft.activeTabIdBySpace)) {
        if (activeId === tabId) {
          draft.activeTabIdBySpace[spaceId] = electActive(spaceId, tabId)
          affectedSpaces.push(spaceId)
        }
      }
    })
  }
  const noPrivateTabs = privateTab && Object.values(getTabsSlice().tabs).every((item) => !isPrivateProfileId(item.profileId))
  if (noPrivateTabs) {
    void endPrivateSession()
  }
  removeFromAllRecents(tabId)
  lastEmittedActiveByWindow.delete(getCurrentWindowId())
  emitActive()
  ctxRef?.events.emit('tab.closed', { tabId })
  ctxRef?.ui.notify()
}

export function createTab(options: {
  url: string
  profileId?: string | null
  spaceId?: string | null
  kind?: TabKind
  folderId?: string | null
  background?: boolean
  beforeId?: string | null
  keepProfile?: boolean
  holdRedirects?: boolean
}): string {
  if (!ctxRef || !currentSpacesHandle()) {
    throw new Error(t('Spaces not ready'))
  }
  const slice = getSpacesSlice()
  const spaceIdResolved = options.spaceId ?? slice.activeSpaceId
  let requestedProfileId: string | null = null
  if (options.profileId && getProfile(options.profileId)) {
    requestedProfileId = options.profileId
  }
  const space = slice.spaces.find((item) => item.id === spaceIdResolved)
  if (!space) {
    throw new Error(t('Space not found'))
  }
  let kind = options.kind ?? 'regular'
  let profileId = requestedProfileId
  if (!profileId || !getProfile(profileId)) {
    profileId = space.defaultProfileId
  }
  if (!options.keepProfile && !isPrivateProfileId(profileId)) {
    profileId = siteProfileFor(options.url) ?? profileId
  }
  if (isPrivateProfileId(profileId)) {
    kind = 'regular'
  }
  const tabId = newId('tb')
  const manager = getTabManager()
  manager.addRecord(tabId, profileId, options.url)
  if (options.holdRedirects) {
    manager.holdSiteRedirects(tabId)
  }
  sliceMutate((draft) => {
    if (kind === 'essential') {
      insertPlacement(draft, tabId, 'essential', null, null, options.beforeId ?? null)
    } else if (kind === 'pinned') {
      insertPlacement(draft, tabId, 'pinned', spaceIdResolved, options.folderId ?? null, options.beforeId ?? null)
    } else {
      insertPlacement(draft, tabId, 'regular', spaceIdResolved, null, options.beforeId ?? null)
    }
    if (isPrivateProfileId(profileId) && draft.placements[tabId]) {
      draft.placements[tabId].private = true
    }
  })
  if (!options.background) {
    activateTab(tabId)
  } else {
    ctxRef.ui.notify()
  }
  return tabId
}

export function importSpaces(plan: SpacesImport): { spaces: number; folders: number; tabs: number; tabIds: string[] } {
  if (!ctxRef || !currentSpacesHandle()) {
    throw new Error(t('Spaces not ready'))
  }
  const manager = getTabManager()
  const ids = {
    spaces: plan.spaces.map(() => newId('sp')),
    folders: plan.folders.map(() => newId('fd')),
    tabs: plan.tabs.map(() => newId('tb'))
  }
  const records = plan.tabs.map((tab, index) => ({
    tabId: ids.tabs[index],
    profileId: tab.profileId,
    url: tab.url,
    title: tab.title,
    favicon: tab.favicon,
    pinnedUrl: tab.pinnedUrl,
    lastActiveAt: tab.lastActiveAt
  }))
  manager.addRecords(records)
  sliceMutate((draft) => {
    applyImport(draft, plan, ids)
  })
  ctxRef.ui.notify()
  return { spaces: plan.spaces.length, folders: plan.folders.length, tabs: plan.tabs.length, tabIds: ids.tabs }
}

export function recoverImportedIcons(tabIds: string[]): void {
  if (tabIds.length === 0) {
    return
  }
  void getTabManager().recoverTabsIcons(tabIds)
}

export function getSpacesImportState(): { spaceNames: string[]; essentialUrls: string[] } {
  const slice = getSpacesSlice()
  const tabs = getTabsSlice().tabs
  const spaceNames = slice.spaces.map((space) => space.name)
  const essentialUrls: string[] = []
  for (const [tabId, placement] of Object.entries(slice.placements)) {
    if (placement.kind !== 'essential') {
      continue
    }
    const record = tabs[tabId]
    if (record) {
      essentialUrls.push(record.url)
    }
  }
  return { spaceNames, essentialUrls }
}

export function activateTab(tabId: string, options?: { force?: boolean }): void {
  const slice = getSpacesSlice()
  const placement = slice.placements[tabId]
  if (!placement) {
    return
  }
  const manager = getTabManager()
  if (isSharedSpaces() && options?.force !== true) {
    const showingWindow = manager.getWindowIdShowingTab(tabId)
    if (showingWindow !== null && showingWindow !== getCurrentWindowId()) {
      focusWindowById(showingWindow)
      return
    }
  }
  if (isSharedSpaces() && options?.force === true) {
    clearTabFromOtherWindows(tabId)
  }
  if (manager.getDockedTabId() === tabId) {
    manager.undockTab()
  }
  const targetSpace = placement.kind === 'essential' ? slice.activeSpaceId : placement.spaceId ?? slice.activeSpaceId
  sliceMutate((draft) => {
    draft.activeSpaceId = targetSpace
    draft.activeTabIdBySpace[targetSpace] = tabId
  })
  lastEmittedActiveByWindow.delete(getCurrentWindowId())
  emitActive()
  ctxRef?.ui.notify()
}

function setActiveSpace(spaceId: string): void {
  const slice = getSpacesSlice()
  if (!slice.spaces.some((space) => space.id === spaceId)) {
    return
  }
  sliceMutate((draft) => {
    draft.activeSpaceId = spaceId
  })
  lastEmittedActiveByWindow.delete(getCurrentWindowId())
  emitActive()
  ctxRef?.ui.notify()
}

function validatedSpaceEmoji(emoji: string | undefined): string | undefined {
  if (emoji !== undefined && !isProfileEmoji(emoji)) {
    throw new Error(t('Choose a single emoji.'))
  }
  return emoji
}

function createSpace(name?: string, emoji?: string, switchTo = true): Space {
  const slice = getSpacesSlice()
  const index = slice.spaces.length
  const chosenEmoji = validatedSpaceEmoji(emoji)
  const space: Space = {
    id: newId('sp'),
    name: name && name.trim() ? name.trim() : t('Space {count}', { count: index + 1 }),
    emoji: chosenEmoji ?? nextEmoji(slice.spaces.map((item) => item.emoji)),
    defaultProfileId: getDefaultProfileId()
  }
  sliceMutate((draft) => {
    draft.spaces.push(space)
    draft.activeTabIdBySpace[space.id] = null
  })
  if (switchTo) {
    setActiveSpace(space.id)
  }
  return space
}

function renameSpace(spaceId: string, name: string, emoji?: string): void {
  const cleaned = name.trim()
  if (!cleaned) {
    throw new Error(t('Space name is required'))
  }
  const chosenEmoji = validatedSpaceEmoji(emoji)
  sliceMutate((draft) => {
    const space = draft.spaces.find((item) => item.id === spaceId)
    if (!space) {
      throw new Error(t('Space not found'))
    }
    space.name = cleaned
    if (chosenEmoji !== undefined) {
      space.emoji = chosenEmoji
    }
  })
}

function moveSpace(spaceId: string, beforeSpaceId: string | null): boolean {
  let moved = false
  sliceMutate((draft) => {
    moved = moveSpaceInState(draft, spaceId, beforeSpaceId)
  })
  return moved
}

async function deleteSpace(spaceId: string): Promise<boolean> {
  const slice = getSpacesSlice()
  if (slice.spaces.length <= 1) {
    throw new Error(t('At least one space must remain'))
  }
  const space = slice.spaces.find((item) => item.id === spaceId)
  if (!space) {
    return false
  }
  const window = BrowserWindow.getFocusedWindow() ?? getMainWindow()
  const answer = await showMessage(window, {
    type: 'warning',
    buttons: [t('Delete'), t('Cancel')],
    defaultId: 1,
    cancelId: 1,
    message: t('Delete the space "{name}"?', { name: space.name }),
    detail: t('The tabs in this space will be closed.')
  })
  if (answer.response !== 0) {
    return false
  }
  const current = getSpacesSlice()
  if (!current.spaces.some((item) => item.id === spaceId)) {
    return false
  }
  if (current.spaces.length <= 1) {
    throw new Error(t('At least one space must remain'))
  }
  const toClose = Object.entries(current.placements)
    .filter(([, placement]) => placement.kind !== 'essential' && placement.spaceId === spaceId)
    .map(([tabId]) => tabId)
  const manager = getTabManager()
  for (const tabId of toClose) {
    manager.removeRecord(tabId)
  }
  sliceMutate((draft) => {
    for (const tabId of toClose) {
      delete draft.placements[tabId]
    }
    draft.folders = draft.folders.filter((folder) => folder.spaceId !== spaceId)
    draft.spaces = draft.spaces.filter((item) => item.id !== spaceId)
    delete draft.activeTabIdBySpace[spaceId]
    if (draft.activeSpaceId === spaceId) {
      draft.activeSpaceId = draft.spaces[0].id
    }
  })
  for (const tabId of toClose) {
    ctxRef?.events.emit('tab.closed', { tabId })
  }
  lastEmittedActiveByWindow.delete(getCurrentWindowId())
  emitActive()
  ctxRef?.ui.notify()
  return true
}

function createFolder(spaceId: string, name: string, tabId?: string | null, parentId?: string | null): string {
  const cleaned = name.trim()
  if (!cleaned) {
    throw new Error(t('Folder name is required'))
  }
  const resolvedParentId = parentId ?? null
  const slice = getSpacesSlice()
  if (resolvedParentId !== null) {
    const parent = slice.folders.find((folder) => folder.id === resolvedParentId)
    if (!parent || parent.spaceId !== spaceId) {
      throw new Error(t('Folder not found'))
    }
    if (folderDepth(slice.folders, resolvedParentId) >= MAX_FOLDER_DEPTH) {
      throw new Error(t('Folder nesting too deep'))
    }
  }
  const folderId = newId('fd')
  let rootTabId: string | null = null
  if (resolvedParentId === null && tabId) {
    const placement = slice.placements[tabId]
    if (placement && placement.kind === 'pinned' && placement.spaceId === spaceId && placement.folderId === null) {
      rootTabId = tabId
    }
  }
  sliceMutate((draft) => {
    if (resolvedParentId === null) {
      draft.folders.push({
        id: folderId,
        spaceId,
        name: cleaned,
        collapsed: false,
        order: 0,
        parentId: null
      })
      let before: RootItem | null = null
      if (rootTabId) {
        before = { type: 'tab', id: rootTabId }
      }
      insertRootItem(draft, spaceId, { type: 'folder', id: folderId }, before)
    } else {
      normalizeFolderOrders(draft, spaceId, resolvedParentId)
      const folderCount = childFolders(draft.folders, spaceId, resolvedParentId).length
      draft.folders.push({
        id: folderId,
        spaceId,
        name: cleaned,
        collapsed: false,
        order: folderCount,
        parentId: resolvedParentId
      })
    }
    if (tabId && draft.placements[tabId]) {
      movePlacement(draft, tabId, 'pinned', spaceId, folderId, null)
    }
  })
  return folderId
}

function moveFolder(
  folderId: string,
  beforeFolderId: string | null,
  parentId?: string | null,
  beforeTabId?: string | null
): boolean {
  const slice = getSpacesSlice()
  const scratchPlacements: SpacesSlice['placements'] = {}
  for (const [tabId, placement] of Object.entries(slice.placements)) {
    scratchPlacements[tabId] = { ...placement }
  }
  const scratch: SpacesSlice = {
    ...slice,
    folders: slice.folders.map((folder) => ({ ...folder })),
    placements: scratchPlacements
  }
  if (!moveFolderInState(scratch, folderId, beforeFolderId, parentId, beforeTabId)) {
    return false
  }
  sliceMutate((draft) => {
    moveFolderInState(draft, folderId, beforeFolderId, parentId, beforeTabId)
  })
  ctxRef?.ui.notify()
  return true
}

function renameFolder(folderId: string, name: string): void {
  const cleaned = name.trim()
  if (!cleaned) {
    throw new Error(t('Folder name is required'))
  }
  sliceMutate((draft) => {
    const folder = draft.folders.find((item) => item.id === folderId)
    if (!folder) {
      throw new Error(t('Folder not found'))
    }
    folder.name = cleaned
  })
}

function deleteFolder(folderId: string): void {
  sliceMutate((draft) => {
    deleteFolderInState(draft, folderId)
  })
}

function toggleFolder(folderId: string): void {
  sliceMutate((draft) => {
    const folder = draft.folders.find((item) => item.id === folderId)
    if (folder) {
      folder.collapsed = !folder.collapsed
    }
  })
}

function cleanRegular(spaceId: string): void {
  const slice = getSpacesSlice()
  const regular = Object.entries(slice.placements)
    .filter(([, placement]) => placement.kind === 'regular' && placement.spaceId === spaceId)
    .map(([tabId]) => tabId)
  for (const tabId of regular) {
    closeTabInternal(tabId, false)
  }
}

function loadedSpaceTabIds(spaceId: string): string[] {
  const slice = getSpacesSlice()
  const tabs = getTabsSlice().tabs
  const manager = getTabManager()
  return Object.entries(slice.placements)
    .filter(
      ([tabId, placement]) =>
        placement.kind !== 'essential' &&
        placement.spaceId === spaceId &&
        Boolean(tabs[tabId]) &&
        !isPrivateProfileId(tabs[tabId].profileId) &&
        manager.getRuntime(tabId).loaded
    )
    .map(([tabId]) => tabId)
}

function unloadSpace(spaceId: string): boolean {
  const tabIds = loadedSpaceTabIds(spaceId)
  for (const tabId of tabIds) {
    unloadTab(tabId)
  }
  return tabIds.length > 0
}

function moveTab(
  tabId: string,
  kind: TabKind,
  spaceId: string | null,
  folderId: string | null,
  beforeTabId: string | null,
  beforeFolderId: string | null = null
): void {
  const slice = getSpacesSlice()
  const previous = slice.placements[tabId]
  if (!previous) {
    throw new Error(t('Tab not found'))
  }
  const record = getTabsSlice().tabs[tabId]
  const tabIsPrivate = Boolean(record && isPrivateProfileId(record.profileId))
  if (tabIsPrivate && kind !== 'regular') {
    return
  }
  if (kind === 'essential') {
    spaceId = null
    folderId = null
  }
  if (kind === 'regular') {
    folderId = null
  }
  if (kind === 'pinned' && folderId) {
    const folder = slice.folders.find((item) => item.id === folderId)
    if (!folder || folder.spaceId !== spaceId) {
      folderId = null
    }
  }
  if (kind !== 'essential' && !spaceId) {
    throw new Error(t('Missing space'))
  }
  const previousSpace = previous.spaceId
  const wasActiveInSpace = previousSpace ? slice.activeTabIdBySpace[previousSpace] === tabId : false
  getTabManager().updateRecord(tabId, (draft) => {
    if (kind === 'regular') {
      draft.pinnedUrl = ''
      draft.pinnedFavicon = ''
    } else if (previous.kind === 'regular' || draft.pinnedUrl === '') {
      draft.pinnedUrl = draft.url
      draft.pinnedFavicon = draft.favicon
    }
  })
  sliceMutate((draft) => {
    movePlacement(draft, tabId, kind, spaceId, folderId, beforeTabId, beforeFolderId)
    if (tabIsPrivate && draft.placements[tabId]) {
      draft.placements[tabId].private = true
    }
    if (kind !== 'essential' && previousSpace && previousSpace !== spaceId && wasActiveInSpace) {
      draft.activeTabIdBySpace[previousSpace] = electActive(previousSpace, tabId)
    }
    if (kind === 'essential' && previousSpace && wasActiveInSpace) {
      draft.activeTabIdBySpace[previousSpace] = tabId
    }
  })
  emitActive()
  ctxRef?.ui.notify()
}

function pinToggle(tabId: string): void {
  const slice = getSpacesSlice()
  const placement = slice.placements[tabId]
  const record = getTabsSlice().tabs[tabId]
  if (!placement || !record) {
    return
  }
  if (placement.kind === 'regular') {
    moveTab(tabId, 'pinned', placement.spaceId, null, null)
    return
  }
  if (placement.kind === 'pinned') {
    moveTab(tabId, 'regular', placement.spaceId, null, null)
  }
}

function makeEssential(tabId: string): void {
  const slice = getSpacesSlice()
  const record = getTabsSlice().tabs[tabId]
  if (!slice.placements[tabId] || !record) {
    return
  }
  moveTab(tabId, 'essential', null, null, null)
}

function pinToSpace(tabId: string): boolean {
  const slice = getSpacesSlice()
  const placement = slice.placements[tabId]
  if (!placement || placement.kind !== 'essential') {
    return false
  }
  moveTab(tabId, 'pinned', slice.activeSpaceId, null, null)
  return true
}

function removeEssential(tabId: string): void {
  const slice = getSpacesSlice()
  const placement = slice.placements[tabId]
  if (!placement || placement.kind !== 'essential') {
    return
  }
  moveTab(tabId, 'regular', slice.activeSpaceId, null, null)
}

function reopenTabWithProfile(
  tabId: string,
  profileId: string,
  mutate?: (draft: TabRecord) => void
): void {
  const manager = getTabManager()
  const preview = manager.isPreviewTab(tabId)
  const placement = getSpacesSlice().placements[tabId]
  const wasActive = getActiveTabId() === tabId
  const isLoaded = manager.getRuntime(tabId).loaded
  manager.destroyView(tabId)
  manager.updateRecord(tabId, (draft) => {
    draft.profileId = profileId
    draft.history = null
    mutate?.(draft)
  })
  if (preview) {
    manager.reopenPreviewView(tabId)
    ctxRef?.ui.notify()
    return
  }
  if (wasActive || (placement && placement.kind === 'essential')) {
    lastEmittedActiveByWindow.delete(getCurrentWindowId())
    emitActive()
  } else if (isLoaded) {
    manager.ensureView(tabId)?.view?.setVisible(false)
  }
  ctxRef?.ui.notify()
}

function openInProfile(tabId: string, profileId: string): boolean {
  const record = getTabsSlice().tabs[tabId]
  if (!record || !getProfile(profileId) || isPrivateProfileId(record.profileId) || isPrivateProfileId(profileId)) {
    return false
  }
  getTabManager().holdSiteRedirects(tabId)
  reopenTabWithProfile(tabId, profileId)
  return true
}

function openSiteInProfile(tabId: string, profileId: string): boolean {
  const record = getTabsSlice().tabs[tabId]
  if (!record || isPrivateProfileId(record.profileId)) {
    return false
  }
  const host = siteKey(record.url)
  if (!host) {
    return false
  }
  setSiteProfile(host, profileId)
  getTabManager().clearSiteExemptions(tabId)
  if (record.profileId !== profileId) {
    reopenTabWithProfile(tabId, profileId)
  }
  return true
}

function openRoutedSite(route: ProfileRoute): void {
  const manager = getTabManager()
  const record = getTabsSlice().tabs[route.tabId]
  if (!record) {
    return
  }
  if (route.existingTabId) {
    activateTab(route.existingTabId)
    return
  }
  if (route.reuse) {
    manager.inheritSiteRoute(route.tabId, route.tabId)
    reopenTabWithProfile(route.tabId, route.profileId, (draft) => {
      draft.url = route.url
      draft.title = ''
      draft.favicon = ''
    })
    return
  }
  const tabId = createTab({
    url: route.url,
    profileId: route.profileId,
    spaceId: getSpacesSlice().placements[route.tabId]?.spaceId,
    background: route.background,
    keepProfile: true
  })
  manager.inheritSiteRoute(route.tabId, tabId)
  if (route.background) {
    manager.ensureView(tabId)
  }
}

function setTabPrivate(tabId: string, makePrivate: boolean): boolean {
  const record = getTabsSlice().tabs[tabId]
  const slice = getSpacesSlice()
  const placement = slice.placements[tabId]
  if (!record || !placement || placement.kind !== 'regular') {
    return false
  }
  const alreadyPrivate = isPrivateProfileId(record.profileId)
  if (alreadyPrivate === makePrivate) {
    return true
  }
  const space = slice.spaces.find((item) => item.id === placement.spaceId)
  const fallbackProfileId = space?.defaultProfileId ?? getDefaultProfileId()
  let targetProfileId = fallbackProfileId
  let returnProfileId: string | undefined = undefined
  if (makePrivate) {
    targetProfileId = PRIVATE_PROFILE_ID
    returnProfileId = record.profileId
  } else if (
    record.returnProfileId &&
    !isPrivateProfileId(record.returnProfileId) &&
    getProfile(record.returnProfileId)
  ) {
    targetProfileId = record.returnProfileId
  }
  sliceMutate((draft) => {
    const current = draft.placements[tabId]
    if (!current) {
      return
    }
    if (makePrivate) {
      current.private = true
    } else {
      delete current.private
    }
  })
  reopenTabWithProfile(tabId, targetProfileId, (draft) => {
    if (makePrivate) {
      draft.returnProfileId = returnProfileId ?? draft.returnProfileId ?? fallbackProfileId
    } else {
      delete draft.returnProfileId
      draft.pinnedUrl = ''
      draft.pinnedFavicon = ''
    }
  })
  if (!makePrivate) {
    const remainingPrivate = Object.values(getTabsSlice().tabs).some((item) => isPrivateProfileId(item.profileId))
    if (!remainingPrivate) {
      void endPrivateSession()
    }
  }
  return true
}

function openInPrivateTab(tabId: string): boolean {
  const record = getTabsSlice().tabs[tabId]
  const slice = getSpacesSlice()
  const placement = slice.placements[tabId]
  if (!record || !placement || isPrivateProfileId(record.profileId)) {
    return false
  }
  const spaceId = placement.kind === 'essential' ? slice.activeSpaceId : placement.spaceId
  if (!spaceId) {
    return false
  }
  createTab({ url: record.url, profileId: PRIVATE_PROFILE_ID, spaceId, kind: 'regular' })
  return true
}

function reopenClosed(): boolean {
  const entry = closedStack().pop()
  if (!entry) {
    return false
  }
  const slice = getSpacesSlice()
  const tabId = newId('tb')
  const manager = getTabManager()
  manager.addRecord(tabId, entry.record.profileId, entry.record.url)
  manager.updateRecord(tabId, (draft) => {
    draft.title = entry.record.title
    draft.favicon = entry.record.favicon
    draft.pinnedUrl = entry.record.pinnedUrl
    draft.pinnedFavicon = entry.record.pinnedFavicon
  })
  let kind = entry.placement.kind
  let spaceId = entry.placement.spaceId
  let folderId = entry.placement.folderId
  if (kind !== 'essential') {
    const spaceExists = slice.spaces.some((space) => space.id === spaceId)
    if (!spaceExists) {
      kind = 'regular'
      spaceId = slice.activeSpaceId
      folderId = null
    }
  }
  if (folderId && !slice.folders.some((folder) => folder.id === folderId)) {
    folderId = null
  }
  sliceMutate((draft) => {
    if (kind === 'essential') {
      insertPlacement(draft, tabId, 'essential', null, null, null)
    } else if (kind === 'pinned') {
      insertPlacement(draft, tabId, 'pinned', spaceId, folderId, null)
    } else {
      insertPlacement(draft, tabId, 'regular', spaceId, null, null)
    }
  })
  activateTab(tabId)
  return true
}

function closeOrUnload(tabId?: string): boolean {
  if (!tabId) {
    const activePreview = getTabManager().getActivePreviewId()
    if (activePreview) {
      return getTabManager().closePreview(activePreview, { remember: true, focus: true })
    }
  }
  const target = tabId ?? getActiveTabId()
  if (!target) {
    return false
  }
  const placement = getSpacesSlice().placements[target]
  if (!placement) {
    return false
  }
  if (placement.kind === 'regular') {
    closeTabInternal(target, true)
    return true
  }
  unloadTab(target)
  return true
}

function applyPinnedReset(
  manager: ReturnType<typeof getTabManager>,
  tabId: string,
  patch: { url: string; history: null; title: string; favicon: string }
): void {
  manager.updateRecord(tabId, (draft) => {
    draft.url = patch.url
    draft.history = patch.history
    draft.title = patch.title
    draft.favicon = patch.favicon
  })
}

function unloadTab(tabId?: string): boolean {
  const target = tabId ?? getActiveTabId()
  if (!target) {
    return false
  }
  const placement = getSpacesSlice().placements[target]
  if (!placement) {
    return false
  }
  const manager = getTabManager()
  const record = getTabsSlice().tabs[target]
  if (record && isPrivateProfileId(record.profileId)) {
    return false
  }
  const patch = placement.kind !== 'regular' && record ? pinnedResetPatch(record) : null
  if (!manager.getRuntime(target).loaded) {
    if (!patch) {
      return false
    }
    applyPinnedReset(manager, target, patch)
    ctxRef?.ui.notify()
    return true
  }
  manager.unloadTab(target, { discardHistory: patch !== null })
  if (patch) {
    applyPinnedReset(manager, target, patch)
  }
  ctxRef?.ui.notify()
  return true
}

function restorePinnedUrl(tabId: string): boolean {
  const record = getTabsSlice().tabs[tabId]
  if (!record || !record.pinnedUrl) {
    return false
  }
  getTabManager().openUrl(tabId, record.pinnedUrl)
  activateTab(tabId)
  return true
}

function setPinnedUrl(tabId: string, url?: string): boolean {
  const slice = getSpacesSlice()
  const placement = slice.placements[tabId]
  const record = getTabsSlice().tabs[tabId]
  if (!record || !placement || placement.kind === 'regular') {
    return false
  }
  if (url !== undefined) {
    const nextUrl = resolveAddress(url)
    if (!nextUrl) {
      return false
    }
    const manager = getTabManager()
    const wasOnPinnedUrl = record.url === record.pinnedUrl
    const loaded = manager.getRuntime(tabId).loaded
    manager.updateRecord(tabId, (draft) => {
      draft.pinnedUrl = nextUrl
      draft.pinnedFavicon = ''
      if (!loaded && wasOnPinnedUrl) {
        draft.url = nextUrl
        draft.history = null
        draft.title = ''
        draft.favicon = ''
      }
    })
    void manager.refreshPinnedIcon(tabId, nextUrl)
    ctxRef?.ui.notify()
    return true
  }
  if (record.url === record.pinnedUrl) {
    return true
  }
  getTabManager().updateRecord(tabId, (draft) => {
    draft.pinnedUrl = draft.url
    draft.pinnedFavicon = draft.favicon
  })
  ctxRef?.ui.notify()
  return true
}

function activateIndex(index: number): boolean {
  const slice = getSpacesSlice()
  const order = visibleOrder(slice, slice.activeSpaceId)
  if (order.length === 0) {
    return false
  }
  let target: string | undefined
  if (index === 9) {
    target = order[order.length - 1]
  } else {
    target = order[index - 1]
  }
  if (!target) {
    return false
  }
  activateTab(target)
  return true
}

function cycle(direction: 1 | -1): boolean {
  const slice = getSpacesSlice()
  const dockedId = getTabManager().getDockedTabId()
  const order = visibleOrder(slice, slice.activeSpaceId).filter((tabId) => tabId !== dockedId)
  if (order.length === 0) {
    return false
  }
  const current = getActiveTabId()
  let position = current ? order.indexOf(current) : -1
  if (position < 0) {
    position = direction === 1 ? -1 : 0
  }
  const next = (position + direction + order.length) % order.length
  activateTab(order[next])
  return true
}

function switchRecent(): boolean {
  const currentId = getActiveTabId()
  const dockedId = getTabManager().getDockedTabId()
  const tabs = getTabsSlice().tabs
  const slice = getSpacesSlice()
  const target = pickRecentTab(recentTabIds(), currentId, (tabId) => {
    if (!tabs[tabId] || !slice.placements[tabId] || tabId === dockedId) {
      return false
    }
    if (isSharedSpaces() && isActiveInAnotherWindow(tabId, getCurrentWindowId())) {
      return false
    }
    return true
  })
  if (!target) {
    return false
  }
  activateTab(target)
  return true
}

function activateSpaceIndex(index: number): boolean {
  const space = getSpacesSlice().spaces[index - 1]
  if (!space) {
    return false
  }
  setActiveSpace(space.id)
  return true
}

function runContextCommand(id: string, args?: unknown): void {
  void ctxRef?.commands.execute(id, args, { source: 'menu' })
}

function toMenuItem(tabId: string, item: TabMenuItem): MenuItemConstructorOptions {
  if (item.type === 'separator') {
    return { type: 'separator' }
  }
  if (item.type === 'newFolder') {
    return { label: item.label, click: () => startNewFolderFromTab(tabId) }
  }
  if (item.type === 'submenu') {
    return {
      label: item.label,
      enabled: item.enabled,
      submenu: item.items.map((child) => toMenuItem(tabId, child))
    }
  }
  if (item.type === 'radio') {
    return {
      label: item.label,
      type: 'radio',
      checked: item.checked,
      click: () => runContextCommand(item.commandId, item.args)
    }
  }
  if (item.type === 'checkbox') {
    return {
      label: item.label,
      type: 'checkbox',
      checked: item.checked,
      click: () => runContextCommand(item.commandId, item.args)
    }
  }
  return {
    label: item.label,
    enabled: item.enabled,
    click: () => runContextCommand(item.commandId, item.args)
  }
}

function startNewFolderFromTab(tabId: string): void {
  const slice = getSpacesSlice()
  const placement = slice.placements[tabId]
  if (!placement) {
    return
  }
  if (placement.kind === 'regular') {
    runContextCommand('tabs.pinToggle', { tabId })
  }
  let parentId: string | null = null
  if (placement.kind === 'pinned' && placement.folderId) {
    const current = slice.folders.find((folder) => folder.id === placement.folderId)
    if (current) {
      if (folderDepth(slice.folders, current.id) >= MAX_FOLDER_DEPTH) {
        parentId = current.parentId ?? null
      } else {
        parentId = current.id
      }
    }
  }
  if (parentId) {
    const parentFolder = slice.folders.find((folder) => folder.id === parentId)
    if (parentFolder && parentFolder.collapsed) {
      runContextCommand('spaces.toggleFolder', { folderId: parentId })
    }
  }
  ctxRef?.ui.push({ type: 'folder-new', tabId, spaceId: placement.spaceId, parentId })
}

function showSpaceSwitchMenu(): void {
  const window = getMainWindow()
  if (!window) {
    return
  }
  const slice = getSpacesSlice()
  const template: MenuItemConstructorOptions[] = slice.spaces.map((space) => ({
    label: `${space.emoji} ${space.name}`,
    type: 'radio' as const,
    checked: space.id === slice.activeSpaceId,
    click: () => runContextCommand('spaces.activate', { spaceId: space.id })
  }))
  template.push(
    { type: 'separator' },
    {
      label: t('New space'),
      click: () => runContextCommand('spaces.create')
    },
    {
      label: t('New folder'),
      click: () => ctxRef?.ui.push({ type: 'folder-new', tabId: null, spaceId: slice.activeSpaceId, parentId: null })
    },
    { type: 'separator' },
    {
      label: t('Manage spaces…'),
      click: () => runContextCommand('shell.openSettings', { section: 'spaces' })
    }
  )
  popupNativeMenu(window, template)
}

function popupNativeMenu(window: Electron.BrowserWindow, template: MenuItemConstructorOptions[]): void {
  nativeMenuOpened()
  Menu.buildFromTemplate(template).popup({
    window,
    callback: () => nativeMenuClosed()
  })
}

function showTabContextMenu(tabId: string): void {
  const window = getMainWindow()
  if (!window) {
    return
  }
  const slice = getSpacesSlice()
  const placement = slice.placements[tabId]
  if (!placement) {
    return
  }
  const record = getTabsSlice().tabs[tabId]
  const manager = getTabManager()
  const runtime = manager.getRuntime(tabId)
  const mediaEntry = ctxRef?.store.getEntry('media')?.data as { muted?: Record<string, boolean> } | undefined
  const muted = Boolean(mediaEntry?.muted?.[tabId])
  const items = buildTabMenuItems({
    tabId,
    kind: placement.kind,
    privateTab: Boolean(record && isPrivateProfileId(record.profileId)),
    muted,
    hasAudio: runtime.audible || muted,
    canPictureInPicture: Boolean(tabPictureInPictureResolver?.(tabId)),
    loaded: runtime.loaded,
    canResetPinnedUrl: Boolean(record && record.pinnedUrl && record.url !== record.pinnedUrl),
    canSetPinnedUrl: Boolean(record && record.url && record.url !== record.pinnedUrl),
    canEditPinnedUrl: Boolean(record && record.pinnedUrl),
    canReloadIcon: Boolean(record && (record.url || record.pinnedUrl)),
    canOpenSiteSettings: Boolean(record && isWebUrl(record.url)),
    inOtherWindow: manager.isActiveInOtherWindow(tabId),
    profiles: getProfiles().map((profile) => ({ id: profile.id, name: profile.name })),
    siteName: siteKey(record?.url ?? ''),
    siteProfileId: getSiteProfiles()[siteKey(record?.url ?? '')] ?? null,
    currentProfileId: record?.profileId ?? null,
    privateTabCount: Object.values(getTabsSlice().tabs).filter((item) => isPrivateProfileId(item.profileId)).length,
    otherSpaces: slice.spaces
      .filter((space) => space.id !== placement.spaceId)
      .map((space) => ({ id: space.id, label: `${space.emoji} ${space.name}` }))
  })
  const template = items.map((item) => toMenuItem(tabId, item))
  popupNativeMenu(window, template)
}

function showSpaceContextMenu(spaceId: string): void {
  const window = getMainWindow()
  if (!window) {
    return
  }
  const slice = getSpacesSlice()
  const space = slice.spaces.find((item) => item.id === spaceId)
  if (!space) {
    return
  }
  const hasRegularTabs = Object.entries(slice.placements).some(
    ([tabId, placement]) =>
      placement.kind === 'regular' && placement.spaceId === spaceId && Boolean(getTabsSlice().tabs[tabId])
  )
  const hasLoadedTabs = loadedSpaceTabIds(spaceId).length > 0
  const template: MenuItemConstructorOptions[] = [
    {
      label: t('New space'),
      click: () => runContextCommand('spaces.create')
    },
    {
      label: t('New folder'),
      click: () => ctxRef?.ui.push({ type: 'folder-new', tabId: null, spaceId: space.id, parentId: null })
    },
    {
      label: t('Manage spaces…'),
      click: () => runContextCommand('shell.openSettings', { section: 'spaces' })
    },
    { type: 'separator' },
    {
      label: t('New private tab'),
      click: () => runContextCommand('private.newTab')
    },
    { type: 'separator' },
    {
      label: t('Rename'),
      click: () => ctxRef?.ui.push({ type: 'space-rename', spaceId })
    },
    {
      label: t('Default profile'),
      submenu: getProfiles().map((profile) => ({
        label: profile.name,
        type: 'radio' as const,
        checked: profile.id === space.defaultProfileId,
        click: () => runContextCommand('spaces.setDefaultProfile', { spaceId, profileId: profile.id })
      }))
    },
    { type: 'separator' },
    {
      label: t('Unload space'),
      enabled: hasLoadedTabs,
      click: () => runContextCommand('spaces.unload', { spaceId })
    }
  ]
  if (hasRegularTabs) {
    template.push({
      label: t('Clear unpinned tabs'),
      click: () => runContextCommand('spaces.cleanRegular', { spaceId })
    })
  }
  template.push(
    { type: 'separator' },
    {
      label: t('Delete space'),
      enabled: slice.spaces.length > 1,
      click: () => runContextCommand('spaces.delete', { spaceId })
    }
  )
  popupNativeMenu(window, template)
}

function showFolderContextMenu(folderId: string): void {
  const window = getMainWindow()
  if (!window) {
    return
  }
  const slice = getSpacesSlice()
  const folder = slice.folders.find((item) => item.id === folderId)
  if (!folder) {
    return
  }
  const parentId = folder.parentId ?? null
  let index = 0
  let moveUpBeforeFolderId: string | null = null
  let moveUpBeforeTabId: string | null = null
  let moveDownBeforeFolderId: string | null = null
  let moveDownBeforeTabId: string | null = null
  let moveDownEnabled = false
  if (parentId === null) {
    const root = rootItems(slice.folders, slice.placements, folder.spaceId)
    index = root.findIndex((item) => item.type === 'folder' && item.id === folderId)
    moveDownEnabled = index >= 0 && index < root.length - 1
    if (index > 0) {
      const previous = root[index - 1]
      if (previous.type === 'folder') {
        moveUpBeforeFolderId = previous.id
      } else {
        moveUpBeforeTabId = previous.id
      }
    }
    if (index >= 0 && index + 2 < root.length) {
      const nextAfter = root[index + 2]
      if (nextAfter.type === 'folder') {
        moveDownBeforeFolderId = nextAfter.id
      } else {
        moveDownBeforeTabId = nextAfter.id
      }
    }
  } else {
    const siblings = childFolders(slice.folders, folder.spaceId, parentId)
    index = siblings.findIndex((item) => item.id === folderId)
    moveDownEnabled = index >= 0 && index < siblings.length - 1
    if (index > 0) {
      moveUpBeforeFolderId = siblings[index - 1].id
    }
    if (index >= 0 && index + 2 < siblings.length) {
      moveDownBeforeFolderId = siblings[index + 2].id
    }
  }
  const moveToItems: MenuItemConstructorOptions[] = [
    {
      label: t('Top level'),
      enabled: parentId !== null,
      click: () => runContextCommand('spaces.moveFolder', { folderId, parentId: null, beforeFolderId: null })
    },
    { type: 'separator' }
  ]
  for (const entry of folderDfs(slice.folders, folder.spaceId)) {
    if (entry.folder.id === folderId) {
      continue
    }
    const isCurrentParent = entry.folder.id === parentId
    const allowed = isCurrentParent || canMoveFolder(slice.folders, folderId, entry.folder.id)
    if (!allowed) {
      continue
    }
    const targetId = entry.folder.id
    moveToItems.push({
      label: folderPath(slice.folders, targetId).join(' / '),
      enabled: !isCurrentParent,
      click: () => runContextCommand('spaces.moveFolder', { folderId, parentId: targetId, beforeFolderId: null })
    })
  }
  const template: MenuItemConstructorOptions[] = [
    {
      label: t('New subfolder'),
      enabled: folderDepth(slice.folders, folderId) < MAX_FOLDER_DEPTH,
      click: () => {
        if (folder.collapsed) {
          runContextCommand('spaces.toggleFolder', { folderId })
        }
        ctxRef?.ui.push({ type: 'folder-new', tabId: null, spaceId: folder.spaceId, parentId: folderId })
      }
    },
    {
      label: t('Move up'),
      enabled: index > 0,
      click: () =>
        runContextCommand('spaces.moveFolder', {
          folderId,
          beforeFolderId: moveUpBeforeFolderId,
          beforeTabId: moveUpBeforeTabId,
          parentId
        })
    },
    {
      label: t('Move down'),
      enabled: moveDownEnabled,
      click: () =>
        runContextCommand('spaces.moveFolder', {
          folderId,
          beforeFolderId: moveDownBeforeFolderId,
          beforeTabId: moveDownBeforeTabId,
          parentId
        })
    },
    {
      label: t('Move to'),
      submenu: moveToItems
    },
    { type: 'separator' },
    {
      label: t('Rename'),
      click: () => ctxRef?.ui.push({ type: 'folder-rename', folderId })
    },
    {
      label: t('Delete folder'),
      click: () => runContextCommand('spaces.deleteFolder', { folderId })
    }
  ]
  popupNativeMenu(window, template)
}

interface SimpleCommand<A> {
  id: string
  title: string
  category: string
  defaultKeys?: string | string[] | null
  scope?: 'browser' | 'any'
  schema: z.ZodType<A>
  parseArgs?: (raw: unknown) => A | null
  run: (args: A) => unknown | Promise<unknown>
}

function registerCommand<A>(def: SimpleCommand<A>): void {
  ctxRef?.commands.register<A>({
    id: def.id,
    title: def.title,
    category: def.category,
    defaultKeys: def.defaultKeys,
    scope: def.scope,
    schema: def.schema,
    parseArgs: def.parseArgs,
    run: (args) => def.run(args)
  })
}

function pickSharedKeepWindow(): Electron.BrowserWindow | null {
  const windows = getWindows().filter((window) => getWindowSlot(window.id) !== null)
  if (windows.length === 0) {
    return null
  }
  const primaryWindow = getPrimaryWindow()
  if (primaryWindow && windows.some((window) => window.id === primaryWindow.id)) {
    return primaryWindow
  }
  const lastFocused = getLastFocusedWindow()
  if (lastFocused && windows.some((window) => window.id === lastFocused.id)) {
    return lastFocused
  }
  return windows[0]
}

function registerSpaces(ctx: FeatureContext): void {
  ctxRef = ctx
  const sliceHandle = ctx.store.register<SpacesSlice>('spaces', {
    version: 3,
    schema: spacesSchema,
    createDefault: createDefaultSpaces,
    migrate: migrateSpacesSlice,
    project: projectSpacesForPersistence
  })
  primarySpacesHandle = sliceHandle
  const attachManagerHandlers = (windowId: number): void => {
    const manager = getTabManagerForWindow(windowId)
    if (!manager) {
      return
    }
    manager.setPopupTabHandler((request) => {
      const tabId = createTab({
        url: request.url,
        profileId: request.profileId,
        background: true,
        keepProfile: true
      })
      return { tabId }
    })
    manager.setOpenUrlHandler((url, background, profileId) => {
      createTab({ url, background, profileId: profileId ?? null, keepProfile: true })
    })
  }
  const enableSharedSpaces = (): void => {
    const keep = pickSharedKeepWindow()
    if (!keep) {
      return
    }
    const keepId = keep.id
    const keepHandle = handlesByWindow.get(keepId)
    if (keepHandle && keepHandle !== sliceHandle) {
      const snapshot = structuredClone(keepHandle.get())
      sliceHandle.update((draft) => {
        draft.spaces = snapshot.spaces
        draft.folders = snapshot.folders
        draft.placements = snapshot.placements
        draft.activeSpaceId = snapshot.activeSpaceId
        draft.activeTabIdBySpace = snapshot.activeTabIdBySpace
      })
    }
    const base = sliceHandle.get()
    const keepSpaceId = base.activeSpaceId
    const keepActive = { ...base.activeTabIdBySpace }
    const windows = getWindows().filter((window) => getWindowSlot(window.id) !== null)
    windowActiveByWindow.clear()
    windowActiveByWindow.set(keepId, {
      activeSpaceId: keepSpaceId,
      activeTabIdBySpace: keepActive
    })
    for (const window of windows) {
      const id = window.id
      handlesByWindow.set(id, sliceHandle)
      attachManagerHandlers(id)
      if (id === keepId) {
        continue
      }
      lastEmittedActiveByWindow.delete(id)
      windowActiveByWindow.set(id, {
        activeSpaceId: keepSpaceId,
        activeTabIdBySpace: Object.fromEntries(base.spaces.map((space) => [space.id, null]))
      })
    }
    emitAllSharedWindows()
    ctx.ui.notify()
  }
  const disableSharedSpaces = (): void => {
    const keep = pickSharedKeepWindow()
    const keepState = keep ? windowActiveByWindow.get(keep.id) : undefined
    if (keep && keepState) {
      sliceHandle.update((draft) => {
        draft.activeSpaceId = keepState.activeSpaceId
        draft.activeTabIdBySpace = keepState.activeTabIdBySpace
      })
    }
    const base = sliceHandle.get()
    const keepId = keep?.id ?? null
    const windows = getWindows().filter((window) => getWindowSlot(window.id) !== null)
    for (const window of windows) {
      const id = window.id
      if (id === keepId) {
        continue
      }
      const state = windowActiveByWindow.get(id)
      const mapping = getCloneTabIdMap(id) ?? new Map<string, string>()
      const cloned = structuredClone({
        ...base,
        activeSpaceId: state?.activeSpaceId ?? base.activeSpaceId,
        activeTabIdBySpace: state?.activeTabIdBySpace ?? base.activeTabIdBySpace
      })
      const placements: SpacesSlice['placements'] = {}
      for (const [tabId, placement] of Object.entries(cloned.placements)) {
        const mapped = mapping.get(tabId)
        if (mapped) {
          placements[mapped] = placement
        }
      }
      cloned.placements = placements
      const activeTabIdBySpace: Record<string, string | null> = {}
      for (const [spaceId, activeId] of Object.entries(cloned.activeTabIdBySpace)) {
        activeTabIdBySpace[spaceId] = activeId ? mapping.get(activeId) ?? null : null
      }
      cloned.activeTabIdBySpace = activeTabIdBySpace
      const slot = getWindowSlot(id) ?? `w${id}`
      const handle = makeSecondarySpacesHandle(ctx, slot, cloned)
      handlesByWindow.set(id, handle)
      attachManagerHandlers(id)
      saveWindowRecord(slot, {
        spaces: projectSpacesForPersistence(structuredClone(cloned)),
        activeSpaceId: cloned.activeSpaceId
      })
      lastEmittedActiveByWindow.delete(id)
      emitActiveForWindow(id)
    }
    windowActiveByWindow.clear()
    ctx.ui.notify()
  }
  ctx.events.on('settings.updated', (payload) => {
    const patch = payload as { sharedWindowTabs?: boolean }
    if (patch.sharedWindowTabs === undefined) {
      return
    }
    const next = patch.sharedWindowTabs === true
    const previous = sharedSpacesMode === true
    sharedSpacesMode = next
    if (next === previous) {
      return
    }
    if (next) {
      enableSharedSpaces()
    } else {
      disableSharedSpaces()
    }
  })
  app.on('before-quit', () => {
    if (!sharedSpacesMode) {
      return
    }
    const keep = pickSharedKeepWindow()
    if (!keep) {
      return
    }
    const state = windowActiveByWindow.get(keep.id)
    if (!state) {
      return
    }
    sliceHandle.update((draft) => {
      draft.activeSpaceId = state.activeSpaceId
      draft.activeTabIdBySpace = state.activeTabIdBySpace
    })
  })
  ctx.events.on('window.created', (payload) => {
    const data = payload as {
      windowId: number
      slot: string
      isPrimary: boolean
      fromWindowId?: number | null
      restored?: boolean
    }
    withWindow(data.windowId, () => {
      lastEmittedActiveByWindow.delete(data.windowId)
      closedStacksByWindow.delete(data.windowId)
      recentByWindow.delete(data.windowId)
      if (sharedSpacesMode === null) {
        sharedSpacesMode = isSharedWindowTabs()
      }
      if (sharedSpacesMode) {
        handlesByWindow.set(data.windowId, sliceHandle)
        const base = sliceHandle.get()
        if (windowActiveByWindow.size === 0) {
          windowActiveByWindow.set(data.windowId, {
            activeSpaceId: base.activeSpaceId,
            activeTabIdBySpace: { ...base.activeTabIdBySpace }
          })
        } else {
          let activeSpaceId = base.activeSpaceId
          if (data.restored) {
            const saved = getSavedWindow(data.slot)
            if (saved?.activeSpaceId && base.spaces.some((space) => space.id === saved.activeSpaceId)) {
              activeSpaceId = saved.activeSpaceId
            }
          } else if (data.fromWindowId) {
            const sourceState = windowActiveByWindow.get(data.fromWindowId)
            if (sourceState) {
              activeSpaceId = sourceState.activeSpaceId
            }
          }
          windowActiveByWindow.set(data.windowId, {
            activeSpaceId,
            activeTabIdBySpace: Object.fromEntries(base.spaces.map((space) => [space.id, null]))
          })
        }
        attachManagerHandlers(data.windowId)
        emitActiveForWindow(data.windowId)
        return
      }
      if (data.isPrimary) {
        handlesByWindow.set(data.windowId, sliceHandle)
        attachManagerHandlers(data.windowId)
        return
      }
      let initial: SpacesSlice | null = null
      if (data.restored) {
        const saved = getSavedWindow(data.slot)?.spaces
        if (saved) {
          const parsed = spacesSchema.safeParse(saved)
          if (parsed.success) {
            initial = parsed.data
          }
        }
      }
      if (!initial) {
        const sourceHandle =
          (data.fromWindowId ? handlesByWindow.get(data.fromWindowId) : undefined) ?? sliceHandle
        const cloned = structuredClone(sourceHandle.get())
        const mapping = getCloneTabIdMap(data.windowId) ?? new Map<string, string>()
        const placements: SpacesSlice['placements'] = {}
        for (const [tabId, placement] of Object.entries(cloned.placements)) {
          const mapped = mapping.get(tabId)
          if (mapped) {
            placements[mapped] = placement
          }
        }
        cloned.placements = placements
        const activeTabIdBySpace: Record<string, string | null> = {}
        for (const [spaceId, activeId] of Object.entries(cloned.activeTabIdBySpace)) {
          activeTabIdBySpace[spaceId] = activeId ? mapping.get(activeId) ?? null : null
        }
        cloned.activeTabIdBySpace = activeTabIdBySpace
        initial = cloned
      }
      const spacesHandle = makeSecondarySpacesHandle(ctx, data.slot, initial)
      handlesByWindow.set(data.windowId, spacesHandle)
      attachManagerHandlers(data.windowId)
      emitActive()
    })
  })
  ctx.events.on('window.closed', (payload) => {
    const data = payload as { windowId: number }
    handlesByWindow.delete(data.windowId)
    windowActiveByWindow.delete(data.windowId)
    lastEmittedActiveByWindow.delete(data.windowId)
    closedStacksByWindow.delete(data.windowId)
    recentByWindow.delete(data.windowId)
  })

  ctx.view.register(() => {
    const slice = getSpacesSlice()
    return {
      spaces: slice.spaces,
      folders: slice.folders,
      placements: slice.placements,
      activeSpaceId: slice.activeSpaceId,
      activeTabIdBySpace: slice.activeTabIdBySpace,
      activeTabId: getActiveTabId(),
      activeProfileId: getActiveProfileId(),
      tabSpanel: tabSpanelView()
    }
  })

  registerCommand({
    id: 'tabs.create',
    title: 'New tab',
    category: 'Tabs',
    schema: z.object({
      url: z.string(),
      profileId: z.string().nullable().optional(),
      background: z.boolean().optional(),
      keepProfile: z.boolean().optional()
    }),
    parseArgs: (raw) => {
      if (!raw || typeof raw !== 'object') {
        return null
      }
      const value = raw as Record<string, unknown>
      if (typeof value.url !== 'string') {
        return null
      }
      if (value.profileId !== undefined && value.profileId !== null && typeof value.profileId !== 'string') {
        return null
      }
      if (value.background !== undefined && typeof value.background !== 'boolean') {
        return null
      }
      if (value.keepProfile !== undefined && typeof value.keepProfile !== 'boolean') {
        return null
      }
      return {
        url: value.url,
        profileId: value.profileId as string | null | undefined,
        background: value.background as boolean | undefined,
        keepProfile: value.keepProfile as boolean | undefined
      }
    },
    run: (args: { url: string; profileId?: string | null; background?: boolean; keepProfile?: boolean }) => {
      const tabId = createTab({
        url: args.url,
        profileId: args.profileId ?? null,
        background: args.background ?? false,
        keepProfile: args.keepProfile,
        holdRedirects: args.keepProfile
      })
      return tabId
    }
  })
  registerCommand({
    id: 'tabs.activate',
    title: 'Switch to tab',
    category: 'Tabs',
    schema: z.object({ tabId: z.string(), force: z.boolean().optional() }),
    parseArgs: (raw) => {
      if (!raw || typeof raw !== 'object') {
        return null
      }
      const tabId = (raw as { tabId?: unknown }).tabId
      const force = (raw as { force?: unknown }).force
      if (typeof tabId !== 'string') {
        return null
      }
      return typeof force === 'boolean' ? { tabId, force } : { tabId }
    },
    run: (args: { tabId: string; force?: boolean }) => {
      activateTab(args.tabId, { force: args.force })
      return true
    }
  })
  registerCommand({
    id: 'tabs.prepare',
    title: 'Start loading tab',
    category: 'Tabs',
    schema: z.object({ tabId: z.string() }),
    parseArgs: (raw) => {
      if (!raw || typeof raw !== 'object') {
        return null
      }
      const tabId = (raw as { tabId?: unknown }).tabId
      return typeof tabId === 'string' ? { tabId } : null
    },
    run: (args: { tabId: string }) => getTabManager().prepareTab(args.tabId)
  })
  registerCommand({
    id: 'tabs.preconnect',
    title: 'Preconnect tab site',
    category: 'Tabs',
    schema: z.object({ tabId: z.string() }),
    parseArgs: (raw) => {
      if (!raw || typeof raw !== 'object') {
        return null
      }
      const tabId = (raw as { tabId?: unknown }).tabId
      return typeof tabId === 'string' ? { tabId } : null
    },
    run: (args: { tabId: string }) => getTabManager().preconnectTab(args.tabId)
  })
  registerCommand({
    id: 'tabs.showInWindow',
    title: 'Show in this window',
    category: 'Tabs',
    schema: z.object({ tabId: z.string() }),
    parseArgs: (raw) => {
      if (!raw || typeof raw !== 'object') {
        return null
      }
      const tabId = (raw as { tabId?: unknown }).tabId
      return typeof tabId === 'string' ? { tabId } : null
    },
    run: (args: { tabId: string }) => {
      activateTab(args.tabId, { force: true })
      return true
    }
  })
  registerCommand({
    id: 'tabs.closeOrUnload',
    title: 'Close or unload tab',
    category: 'Tabs',
    defaultKeys: 'Cmd+W',
    scope: 'browser',
    schema: z.object({ tabId: z.string().optional() }).optional(),
    run: (args?: { tabId?: string }) => closeOrUnload(args?.tabId)
  })
  registerCommand({
    id: 'tabs.unload',
    title: 'Unload tab',
    category: 'Tabs',
    scope: 'browser',
    schema: z.object({ tabId: z.string().optional() }).optional(),
    run: (args?: { tabId?: string }) => unloadTab(args?.tabId)
  })
  registerCommand({
    id: 'tabs.close',
    title: 'Close tab',
    category: 'Tabs',
    scope: 'browser',
    schema: z.object({ tabId: z.string().optional() }).optional(),
    run: (args?: { tabId?: string }) => {
      if (!args?.tabId) {
        const activePreview = getTabManager().getActivePreviewId()
        if (activePreview) {
          return getTabManager().closePreview(activePreview, { remember: true, focus: true })
        }
      }
      const target = args?.tabId ?? getActiveTabId()
      if (!target) {
        return false
      }
      closeTabInternal(target, true)
      return true
    }
  })
  registerCommand({
    id: 'tabs.reopenClosed',
    title: 'Reopen closed tab',
    category: 'Tabs',
    defaultKeys: 'Shift+Cmd+T',
    scope: 'browser',
    schema: z.undefined(),
    run: () => reopenClosed()
  })
  registerCommand({
    id: 'tabs.pinToggle',
    title: 'Pin or unpin tab',
    category: 'Tabs',
    defaultKeys: 'Cmd+D',
    scope: 'browser',
    schema: z.object({ tabId: z.string().optional() }).optional(),
    run: (args?: { tabId?: string }) => {
      const target = args?.tabId ?? getActiveTabId()
      if (!target) {
        return false
      }
      pinToggle(target)
      return true
    }
  })
  registerCommand({
    id: 'tabs.makeEssential',
    title: 'Add to essentials',
    category: 'Tabs',
    schema: z.object({ tabId: z.string().optional() }).optional(),
    run: (args?: { tabId?: string }) => {
      const target = args?.tabId ?? getActiveTabId()
      if (!target) {
        return false
      }
      makeEssential(target)
      return true
    }
  })
  registerCommand({
    id: 'tabs.removeEssential',
    title: 'Remove from essentials',
    category: 'Tabs',
    schema: z.object({ tabId: z.string() }),
    run: (args: { tabId: string }) => {
      removeEssential(args.tabId)
      return true
    }
  })
  registerCommand({
    id: 'tabs.pinToSpace',
    title: 'Pin to space',
    category: 'Tabs',
    schema: z.object({ tabId: z.string() }),
    run: (args: { tabId: string }) => pinToSpace(args.tabId)
  })
  registerCommand({
    id: 'tabs.moveToSpace',
    title: 'Move to space',
    category: 'Tabs',
    schema: z.object({ tabId: z.string(), spaceId: z.string() }),
    run: (args: { tabId: string; spaceId: string }) => {
      const placement = getSpacesSlice().placements[args.tabId]
      if (!placement) {
        return false
      }
      const targetKind: TabKind = placement.kind === 'pinned' ? 'pinned' : 'regular'
      moveTab(args.tabId, targetKind, args.spaceId, null, null)
      return true
    }
  })
  registerCommand({
    id: 'tabs.moveTab',
    title: 'Move tab',
    category: 'Tabs',
    schema: z.object({
      tabId: z.string(),
      kind: z.enum(['essential', 'pinned', 'regular']),
      spaceId: z.string().nullable(),
      folderId: z.string().nullable(),
      beforeTabId: z.string().nullable().optional(),
      beforeFolderId: z.string().nullable().optional()
    }),
    run: (args: {
      tabId: string
      kind: TabKind
      spaceId: string | null
      folderId: string | null
      beforeTabId?: string | null
      beforeFolderId?: string | null
    }) => {
      moveTab(args.tabId, args.kind, args.spaceId, args.folderId, args.beforeTabId ?? null, args.beforeFolderId ?? null)
      return true
    }
  })
  registerCommand({
    id: 'tabs.openInProfile',
    title: 'Change tab profile',
    category: 'Tabs',
    schema: z.object({ tabId: z.string(), profileId: z.string() }),
    run: (args: { tabId: string; profileId: string }) => openInProfile(args.tabId, args.profileId)
  })
  registerCommand({
    id: 'tabs.openSiteInProfile',
    title: 'Always open site in profile',
    category: 'Tabs',
    schema: z.object({ tabId: z.string(), profileId: z.string() }),
    run: (args: { tabId: string; profileId: string }) => openSiteInProfile(args.tabId, args.profileId)
  })
  registerCommand({
    id: 'tabs.setPrivate',
    title: 'Private tab',
    category: 'Private',
    scope: 'any',
    schema: z.object({
      tabId: z.string(),
      private: z.preprocess(
        (value) => (value === 'true' ? true : value === 'false' ? false : value),
        z.boolean()
      )
    }),
    run: (args: { tabId: string; private: boolean }) => setTabPrivate(args.tabId, args.private)
  })
  registerCommand({
    id: 'tabs.openInPrivateTab',
    title: 'Open in a private tab',
    category: 'Private',
    scope: 'any',
    schema: z.object({ tabId: z.string() }),
    run: (args: { tabId: string }) => openInPrivateTab(args.tabId)
  })
  registerCommand({
    id: 'tabs.restorePinnedUrl',
    title: 'Reset to pinned URL',
    category: 'Tabs',
    schema: z.object({ tabId: z.string() }),
    run: (args: { tabId: string }) => restorePinnedUrl(args.tabId)
  })
  registerCommand({
    id: 'tabs.setPinnedUrl',
    title: 'Use current page as pinned URL',
    category: 'Tabs',
    schema: z.object({ tabId: z.string(), url: z.string().optional() }),
    run: (args: { tabId: string; url?: string }) => setPinnedUrl(args.tabId, args.url)
  })
  registerCommand({
    id: 'tabs.activateIndex',
    title: 'Go to tab',
    category: 'Tabs',
    schema: z.object({ index: z.number() }),
    run: (args: { index: number }) => activateIndex(args.index)
  })
  registerCommand({
    id: 'tabs.switchRecent',
    title: 'Switch to last tab',
    category: 'Tabs',
    defaultKeys: 'Ctrl+Tab',
    scope: 'browser',
    schema: z.undefined(),
    run: () => switchRecent()
  })
  registerCommand({
    id: 'tabs.next',
    title: 'Next tab',
    category: 'Tabs',
    defaultKeys: 'Alt+Cmd+Right',
    scope: 'browser',
    schema: z.undefined(),
    run: () => cycle(1)
  })
  registerCommand({
    id: 'tabs.prev',
    title: 'Previous tab',
    category: 'Tabs',
    defaultKeys: 'Alt+Cmd+Left',
    scope: 'browser',
    schema: z.undefined(),
    run: () => cycle(-1)
  })

  registerCommand({
    id: 'spaces.create',
    title: 'New space',
    category: 'Spaces',
    schema: z
      .object({ name: z.string().optional(), emoji: z.string().optional(), activate: z.boolean().optional() })
      .optional(),
    run: (args?: { name?: string; emoji?: string; activate?: boolean }) => {
      const activate = args?.activate !== false
      const space = createSpace(args?.name, args?.emoji, activate)
      if (!args?.name && activate) {
        ctxRef?.ui.push({ type: 'space-rename', spaceId: space.id })
      }
      return space
    }
  })
  registerCommand({
    id: 'spaces.rename',
    title: 'Rename space',
    category: 'Spaces',
    schema: z.object({ spaceId: z.string(), name: z.string(), emoji: z.string().optional() }),
    run: (args: { spaceId: string; name: string; emoji?: string }) => {
      renameSpace(args.spaceId, args.name, args.emoji)
      return true
    }
  })
  registerCommand({
    id: 'spaces.move',
    title: 'Move space',
    category: 'Spaces',
    schema: z.object({ spaceId: z.string(), beforeSpaceId: z.string().nullable() }),
    run: (args: { spaceId: string; beforeSpaceId: string | null }) => moveSpace(args.spaceId, args.beforeSpaceId)
  })
  registerCommand({
    id: 'spaces.delete',
    title: 'Delete space',
    category: 'Spaces',
    schema: z.object({ spaceId: z.string() }),
    run: (args: { spaceId: string }) => {
      closeTabSpanel(false)
      return deleteSpace(args.spaceId)
    }
  })
  registerCommand({
    id: 'spaces.activate',
    title: 'Switch space',
    category: 'Spaces',
    schema: z.object({ spaceId: z.string() }),
    run: (args: { spaceId: string }) => {
      closeTabSpanel(false)
      setActiveSpace(args.spaceId)
      return true
    }
  })
  for (let index = 1; index <= 9; index += 1) {
    registerCommand({
      id: `spaces.activate${index}`,
      title: `Go to space ${index}`,
      category: 'Spaces',
      defaultKeys: `Ctrl+${index}`,
      scope: 'browser',
      schema: z.undefined(),
      run: () => activateSpaceIndex(index)
    })
  }
  for (let index = 1; index <= 9; index += 1) {
    registerCommand({
      id: `tabs.activate${index}`,
      title: index === 9 ? 'Go to last tab' : `Go to tab ${index}`,
      category: 'Tabs',
      defaultKeys: `Cmd+${index}`,
      scope: 'browser',
      schema: z.undefined(),
      run: () => activateIndex(index)
    })
  }
  registerCommand({
    id: 'spaces.setDefaultProfile',
    title: 'Set space default profile',
    category: 'Spaces',
    schema: z.object({ spaceId: z.string(), profileId: z.string() }),
    run: (args: { spaceId: string; profileId: string }) => {
      if (!getProfile(args.profileId)) {
        throw new Error(t('Profile not found'))
      }
      sliceMutate((draft) => {
        const space = draft.spaces.find((item) => item.id === args.spaceId)
        if (space) {
          space.defaultProfileId = args.profileId
        }
      })
      return true
    }
  })
  registerCommand({
    id: 'spaces.newFolder',
    title: 'New folder',
    category: 'Spaces',
    schema: z
      .object({ spaceId: z.string().optional(), parentId: z.string().nullable().optional() })
      .optional(),
    run: (args?: { spaceId?: string; parentId?: string | null }) => {
      const targetSpaceId = args?.spaceId ?? currentSpaceId()
      ctxRef?.ui.push({
        type: 'folder-new',
        tabId: null,
        spaceId: targetSpaceId,
        parentId: args?.parentId ?? null
      })
      return true
    }
  })
  registerCommand({
    id: 'spaces.createFolder',
    title: 'New folder',
    category: 'Spaces',
    schema: z
      .object({
        spaceId: z.string().optional(),
        name: z.string(),
        tabId: z.string().nullable().optional(),
        parentId: z.string().nullable().optional()
      })
      .optional(),
    run: (args?: { spaceId?: string; name: string; tabId?: string | null; parentId?: string | null }) => {
      const spaceId = args?.spaceId ?? currentSpaceId()
      return createFolder(spaceId, args?.name ?? t('Folder'), args?.tabId ?? null, args?.parentId ?? null)
    }
  })
  registerCommand({
    id: 'spaces.moveFolder',
    title: 'Move folder',
    category: 'Spaces',
    schema: z.object({
      folderId: z.string(),
      beforeFolderId: z.string().nullable(),
      parentId: z.string().nullable().optional(),
      beforeTabId: z.string().nullable().optional()
    }),
    run: (args: {
      folderId: string
      beforeFolderId: string | null
      parentId?: string | null
      beforeTabId?: string | null
    }) => {
      return moveFolder(args.folderId, args.beforeFolderId, args.parentId, args.beforeTabId ?? null)
    }
  })
  registerCommand({
    id: 'spaces.renameFolder',
    title: 'Rename folder',
    category: 'Spaces',
    schema: z.object({ folderId: z.string(), name: z.string() }),
    run: (args: { folderId: string; name: string }) => {
      renameFolder(args.folderId, args.name)
      return true
    }
  })
  registerCommand({
    id: 'spaces.deleteFolder',
    title: 'Delete folder',
    category: 'Spaces',
    schema: z.object({ folderId: z.string() }),
    run: (args: { folderId: string }) => {
      closeTabSpanel(false)
      deleteFolder(args.folderId)
      return true
    }
  })
  registerCommand({
    id: 'spaces.toggleFolder',
    title: 'Expand or collapse folder',
    category: 'Spaces',
    schema: z.object({ folderId: z.string() }),
    run: (args: { folderId: string }) => {
      toggleFolder(args.folderId)
      return true
    }
  })
  registerCommand({
    id: 'spaces.cleanRegular',
    title: 'Clear unpinned tabs',
    category: 'Spaces',
    schema: z.object({ spaceId: z.string().optional() }).optional(),
    run: (args?: { spaceId?: string }) => {
      cleanRegular(args?.spaceId ?? currentSpaceId())
      return true
    }
  })
  registerCommand({
    id: 'spaces.unload',
    title: 'Unload space',
    category: 'Spaces',
    schema: z.object({ spaceId: z.string().optional() }).optional(),
    run: (args?: { spaceId?: string }) => unloadSpace(args?.spaceId ?? currentSpaceId())
  })
  registerCommand({
    id: 'private.closeSession',
    title: 'Close all private tabs',
    category: 'Private',
    scope: 'any',
    schema: z.object({}).optional(),
    run: () => closePrivateSession()
  })
  registerCommand({
    id: 'spaces.switchMenu',
    title: 'Switch space',
    category: 'Spaces',
    schema: z.undefined(),
    run: () => {
      showSpaceSwitchMenu()
      return true
    }
  })
  registerCommand({
    id: 'tabs.listMenu',
    title: 'All tabs panel',
    category: 'Tabs',
    schema: z.object({
      spaceId: z.string(),
      anchor: z.object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() }).optional()
    }),
    run: (args: { spaceId: string; anchor?: { x: number; y: number; width: number; height: number } }) => {
      const anchor = args.anchor ?? { x: 8, y: TOP_TABS_STRIP_HEIGHT, width: 0, height: 0 }
      openAllTabsPanel(args.spaceId, anchor)
      return true
    }
  })
  registerCommand({
    id: 'spaces.closeTabPanel',
    title: 'Close tab panel',
    category: 'Spaces',
    schema: z.undefined(),
    run: () => {
      closeTabSpanel()
      return true
    }
  })
  registerCommand({
    id: 'spaces.contextMenu',
    title: 'Context menu',
    category: 'Spaces',
    schema: z.object({ kind: z.enum(['tab', 'space', 'folder']), id: z.string() }),
    run: (args: { kind: 'tab' | 'space' | 'folder'; id: string }) => {
      if (args.kind === 'tab') {
        showTabContextMenu(args.id)
      } else if (args.kind === 'space') {
        showSpaceContextMenu(args.id)
      } else {
        showFolderContextMenu(args.id)
      }
      return true
    }
  })
  registerPanelTabs(ctx, {
    getSpacesSlice,
    mutateSpaces: sliceMutate,
    electActive,
    emitActive,
    detachFromOtherWindows: clearTabFromOtherWindows
  })
  setupTabDrop(ctx, { activateTab })
  setupTabSpanel(ctx, { getSlice: getSpacesSlice })
  ctx.events.on('tab.unloaded', (payload) => {
    const data = payload as { tabId: string }
    removeFromAllRecents(data.tabId)
    let changed = false
    sliceMutate((draft) => {
      for (const space of draft.spaces) {
        if (draft.activeTabIdBySpace[space.id] === data.tabId) {
          draft.activeTabIdBySpace[space.id] = electActive(space.id, data.tabId)
          changed = true
        }
      }
    })
    if (changed) {
      emitActive()
    }
    ctx.ui.notify()
  })

  ctx.events.on('profile.usage', (payload) => {
    const data = payload as { profileId: string; uses: string[] }
    const slice = getSpacesSlice()
    for (const space of slice.spaces) {
      if (space.defaultProfileId === data.profileId) {
        data.uses.push(t('space "{name}"', { name: space.name }))
      }
    }
    const tabsSlice = getTabsSlice()
    let tabCount = 0
    for (const record of Object.values(tabsSlice.tabs)) {
      if (record.profileId === data.profileId) {
        tabCount += 1
      }
    }
    if (tabCount > 0) {
      let tabUses = t('{count} tabs', { count: tabCount })
      if (tabCount === 1) {
        tabUses = t('{count} tab', { count: tabCount })
      }
      data.uses.push(tabUses)
    }
  })
}

export function adoptTabRecord(tabId: string, options?: { activate?: boolean }): boolean {
  const tabs = getTabsSlice().tabs
  if (!tabs[tabId]) {
    return false
  }
  const slice = getSpacesSlice()
  if (!slice.placements[tabId]) {
    const spaceId = slice.activeSpaceId
    sliceMutate((draft) => {
      if (!draft.placements[tabId]) {
        insertPlacement(draft, tabId, 'regular', spaceId, null, null)
      }
      if (isPrivateProfileId(tabs[tabId].profileId) && draft.placements[tabId]) {
        draft.placements[tabId].private = true
      }
    })
  }
  if (options?.activate !== false) {
    activateTab(tabId)
  } else {
    ctxRef?.ui.notify()
  }
  return true
}

export function rememberClosedPreview(record: TabRecord): void {
  if (isPrivateProfileId(record.profileId)) {
    return
  }
  const copy: TabRecord = { ...record }
  delete copy.previewOf
  const placement: Placement = {
    kind: 'regular',
    spaceId: currentSpaceId(),
    folderId: null,
    order: 0
  }
  closedStack().push({ record: copy, placement, closedAt: Date.now() })
  while (closedStack().length > MAX_CLOSED_TABS) {
    closedStack().shift()
  }
}

function startSpaces(): void {
  const current = getSpacesSlice()
  const repairPlacements: SpacesSlice['placements'] = {}
  for (const [tabId, placement] of Object.entries(current.placements)) {
    repairPlacements[tabId] = { ...placement }
  }
  const repairSlice: SpacesSlice = {
    ...current,
    folders: current.folders.map((folder) => ({ ...folder })),
    placements: repairPlacements
  }
  if (repairFolderTree(repairSlice)) {
    sliceMutate((draft) => {
      draft.folders = repairSlice.folders
      draft.placements = repairSlice.placements
    })
  }
  if (getSpacesSlice().spaces.length === 0) {
    sliceMutate((draft) => {
      const space: Space = {
        id: newId('sp'),
        name: t('Personal'),
        emoji: '🏠',
        defaultProfileId: getDefaultProfileId()
      }
      draft.spaces.push(space)
      draft.activeSpaceId = space.id
      draft.activeTabIdBySpace[space.id] = null
    })
  }
  const manager = getTabManagerForWindow(getCurrentWindowId()) ?? getTabManager()
  manager.setPopupTabHandler((request) => {
    const tabId = createTab({
      url: request.url,
      profileId: request.profileId,
      background: true,
      keepProfile: true
    })
    return { tabId }
  })
  manager.setOpenUrlHandler((url, background, profileId) => {
    createTab({ url, background, profileId: profileId ?? null, keepProfile: true })
  })
  ctxRef?.events.on('tab.profile-route', (payload) => {
    const route = payload as ProfileRoute
    withWindow(route.windowId, () => openRoutedSite(route))
  })
  ctxRef?.events.on('popup.tab-created', (payload) => {
    const data = payload as { tabId: string; activate: boolean }
    if (data.activate) {
      activateTab(data.tabId)
    }
  })
  const sliceNow = getSpacesSlice()
  for (const space of sliceNow.spaces) {
    if (!(space.id in sliceNow.activeTabIdBySpace)) {
      sliceMutate((draft) => {
        draft.activeTabIdBySpace[space.id] = null
      })
    }
  }
  const validSpace = sliceNow.spaces.some((space) => space.id === sliceNow.activeSpaceId)
  if (!validSpace) {
    sliceMutate((draft) => {
      draft.activeSpaceId = draft.spaces[0].id
    })
  }
  emitActive()
}

export function registerSpacesFeature(ctx: FeatureContext): void {
  registerSpaces(ctx)
}

export function startSpacesFeature(): void {
  startSpaces()
}

export async function stopSpacesFeature(): Promise<void> {
  const privateTabs = Object.entries(getTabsSlice().tabs)
    .filter(([, record]) => isPrivateProfileId(record.profileId))
    .map(([tabId]) => tabId)
  const manager = getTabManagerForWindow(getCurrentWindowId())
  if (manager) {
    for (const tabId of privateTabs) {
      try {
        manager.removeRecord(tabId)
      } catch {}
    }
  }
  await endPrivateSession()
}
