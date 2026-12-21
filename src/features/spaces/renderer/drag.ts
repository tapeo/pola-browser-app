import { useEffect, useState } from 'react'
import { invoke } from '@/shared/renderer/pola'

export interface DragItem {
  kind: 'tab' | 'folder'
  id: string
}

let dragging: DragItem | null = null
const listeners = new Set<(item: DragItem | null) => void>()

function setDragging(item: DragItem | null): void {
  dragging = item
  for (const listener of listeners) {
    listener(item)
  }
}

export function clearDraggingTabLocal(): void {
  if (dragging && dragging.kind === 'tab') {
    setDragging(null)
  }
}

let globalListenersInstalled = false

function installGlobalDragListeners(): void {
  if (globalListenersInstalled || typeof window === 'undefined') {
    return
  }
  globalListenersInstalled = true
  const endTabDrag = () => {
    if (dragging && dragging.kind === 'tab') {
      setDraggingTab(null)
    }
  }
  window.addEventListener('dragend', endTabDrag)
  window.addEventListener('blur', endTabDrag)
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      endTabDrag()
    }
  })
}

installGlobalDragListeners()

let tabDragPrepared = false

export function prepareTabDrag(): void {
  if (tabDragPrepared) {
    return
  }
  tabDragPrepared = true
  void invoke('spaces.tabDragPrepare', {})
}

export function setDraggingTab(tabId: string | null): void {
  if (tabId === null) {
    if (dragging && dragging.kind === 'tab') {
      setDragging(null)
      void invoke('spaces.tabDragEnd', {})
    }
    return
  }
  const alreadyDragging = dragging !== null && dragging.kind === 'tab' && dragging.id === tabId
  setDragging({ kind: 'tab', id: tabId })
  if (!alreadyDragging) {
    void invoke('spaces.tabDragStart', { tabId })
  }
}

export function setDraggingFolder(folderId: string | null): void {
  if (folderId === null) {
    if (dragging && dragging.kind === 'folder') {
      setDragging(null)
    }
    return
  }
  setDragging({ kind: 'folder', id: folderId })
}

export function getDraggingTab(): string | null {
  if (dragging && dragging.kind === 'tab') {
    return dragging.id
  }
  return null
}

export function getDraggingFolder(): string | null {
  if (dragging && dragging.kind === 'folder') {
    return dragging.id
  }
  return null
}

export function subscribeDragging(listener: (item: DragItem | null) => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function useDraggingTab(): string | null {
  const [tabId, setTabId] = useState<string | null>(() => getDraggingTab())
  useEffect(() => {
    setTabId(getDraggingTab())
    return subscribeDragging((item) => {
      let next: string | null = null
      if (item && item.kind === 'tab') {
        next = item.id
      }
      setTabId(next)
    })
  }, [])
  return tabId
}
