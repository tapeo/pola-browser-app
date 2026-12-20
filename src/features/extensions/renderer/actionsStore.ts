import { useEffect, useSyncExternalStore } from 'react'
import type { ExtensionInfo } from '@/shared/common/types'
import type { ExtensionAction, ExtensionActionState } from '@/shared/renderer/global'

export interface ResolvedExtensionAction {
  id: string
  title: string
  text: string
  color: string
  iconModified?: number
}

interface ActionsSnapshot {
  partition: string | null
  actions: ExtensionAction[]
}

const EMPTY_ACTIONS: ExtensionAction[] = []
const listeners = new Set<() => void>()

let bridgeListenerReady = false
let currentPartition: string | null = null
let loadingPartition: string | null = null
let requestId = 0
let snapshot: ActionsSnapshot = { partition: null, actions: EMPTY_ACTIONS }

function notify(): void {
  for (const listener of listeners) {
    listener()
  }
}

function applyState(partition: string, state: ExtensionActionState): void {
  if (partition !== currentPartition) {
    return
  }
  let actions = EMPTY_ACTIONS
  if (Array.isArray(state.actions)) {
    actions = state.actions
  }
  snapshot = { partition, actions }
  notify()
}

function handleBridgeUpdate(state: ExtensionActionState): void {
  if (!currentPartition) {
    return
  }
  if (loadingPartition !== null) {
    return
  }
  applyState(currentPartition, state)
}

function ensureBridgeListener(): void {
  if (bridgeListenerReady) {
    return
  }
  if (typeof window === 'undefined' || !window.browserAction) {
    return
  }
  bridgeListenerReady = true
  window.browserAction.addEventListener('update', handleBridgeUpdate)
}

function subscribe(listener: () => void): () => void {
  ensureBridgeListener()
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function getSnapshot(): ActionsSnapshot {
  return snapshot
}

async function loadPartition(partition: string, token: number): Promise<void> {
  let actions = EMPTY_ACTIONS
  try {
    const state = await window.browserAction.getState(partition)
    if (Array.isArray(state.actions)) {
      actions = state.actions
    }
  } catch {
    actions = EMPTY_ACTIONS
  }
  if (partition !== currentPartition || token !== requestId) {
    return
  }
  snapshot = { partition, actions }
  loadingPartition = null
  notify()
}

export function setPartition(partition: string | null): void {
  if (partition === currentPartition) {
    return
  }
  if (typeof window !== 'undefined' && window.browserAction && currentPartition) {
    window.browserAction.removeObserver(currentPartition)
  }
  currentPartition = partition
  requestId += 1
  loadingPartition = null
  snapshot = { partition, actions: EMPTY_ACTIONS }
  notify()

  if (!partition || typeof window === 'undefined' || !window.browserAction) {
    return
  }
  ensureBridgeListener()
  window.browserAction.addObserver(partition)
  loadingPartition = partition
  void loadPartition(partition, requestId)
}

export function useExtensionActions(partition: string | null): ExtensionAction[] {
  useEffect(() => {
    setPartition(partition)
    return () => {
      setPartition(null)
    }
  }, [partition])

  const current = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)
  if (current.partition !== partition) {
    return EMPTY_ACTIONS
  }
  return current.actions
}

export function resolveActionForTab(action: ExtensionAction, tabId: number | null): ResolvedExtensionAction {
  let tab = undefined
  if (tabId !== null) {
    tab = action.tabs?.[String(tabId)]
  }
  let title = action.title ?? ''
  if (tab?.title !== undefined) {
    title = tab.title
  }
  let text = action.text ?? ''
  if (tab?.text !== undefined) {
    text = tab.text
  }
  let color = action.color ?? ''
  if (tab?.color !== undefined) {
    color = tab.color
  }
  let iconModified = action.iconModified
  if (tab?.iconModified !== undefined) {
    iconModified = tab.iconModified
  }
  return { id: action.id, title, text, color, iconModified }
}

export function extensionActionName(action: ExtensionAction, extensions: ExtensionInfo[]): string {
  const extension = extensions.find((item) => item.id === action.id)
  if (extension && extension.name) {
    return extension.name
  }
  if (action.title) {
    return action.title
  }
  return action.id
}

export function sortActionsByName(actions: ExtensionAction[], extensions: ExtensionInfo[]): ExtensionAction[] {
  return [...actions].sort((left, right) => {
    const leftName = extensionActionName(left, extensions)
    const rightName = extensionActionName(right, extensions)
    return leftName.localeCompare(rightName, undefined, { sensitivity: 'base' })
  })
}

export function actionIconUrl(id: string, tabId: number, partition: string, iconModified?: number): string {
  const params = new URLSearchParams({
    tabId: String(tabId),
    partition
  })
  if (iconModified !== undefined) {
    params.set('t', String(iconModified))
  }
  return `crx://extension-icon/${encodeURIComponent(id)}/32/2?${params.toString()}`
}
