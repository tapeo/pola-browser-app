import type { CommandResult, UiEvent, ViewState } from '@/shared/common/types'

export interface ExtensionActionTab {
  title?: string
  text?: string
  color?: string
  iconModified?: number
}

export interface ExtensionAction {
  id: string
  title?: string
  text?: string
  color?: string
  popup?: string
  iconModified?: number
  tabs?: Record<string, ExtensionActionTab>
}

export interface ExtensionActionState {
  activeTabId?: number
  actions: ExtensionAction[]
}

export interface BrowserActionActivateDetails {
  eventType: 'click' | 'contextmenu'
  extensionId: string
  tabId: number
  alignment?: string
  anchorRect: {
    x: number
    y: number
    width: number
    height: number
  }
}

interface BrowserActionBridge {
  getState(partition: string): Promise<ExtensionActionState>
  activate(partition: string, details: BrowserActionActivateDetails): Promise<void>
  addEventListener(name: 'update', listener: (state: ExtensionActionState) => void): void
  addObserver(partition: string): void
  removeObserver(partition: string): void
}

declare global {
  interface Window {
    pola: {
      invoke(command: string, args?: unknown): Promise<CommandResult>
      onView(listener: (view: ViewState) => void): () => void
      onUi(listener: (event: UiEvent) => void): () => void
      platform: string
    }
    browserAction: BrowserActionBridge
  }
}

export {}
