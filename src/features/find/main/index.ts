import { z } from 'zod'
import { FIND_BAR_HEIGHT } from '@/shared/common/constants'
import type { FindView } from '@/shared/common/types'
import type { FeatureContext } from '@/shared/main/feature'
import { getTabManager, withOwnerTab } from '@/features/tabs/main'
import { focusMainContent, getCurrentWindowId } from '@/features/shell/main'

let ctxRef: FeatureContext | null = null
const states = new Map<number, FindView>()

function state(): FindView {
  const id = getCurrentWindowId()
  let value = states.get(id)
  if (!value) {
    value = { open: false, query: '', matches: 0, activeMatch: 0 }
    states.set(id, value)
  }
  return value
}

function activeWebContents() {
  return getTabManager().getActiveWebContents()
}

function setState(patch: Partial<FindView>): void {
  const id = getCurrentWindowId()
  states.set(id, { ...state(), ...patch })
  ctxRef?.ui.notify()
}

function openFind(): boolean {
  const wc = activeWebContents()
  if (!wc) {
    return false
  }
  setState({ open: true, query: '', matches: 0, activeMatch: 0 })
  ctxRef?.layout.refresh()
  focusMainContent()
  ctxRef?.ui.push({ type: 'focus-find' })
  ctxRef?.ui.notify()
  return true
}

function closeFind(): boolean {
  const wc = activeWebContents()
  if (wc && !wc.isDestroyed()) {
    wc.stopFindInPage('clearSelection')
  }
  setState({ open: false, query: '', matches: 0, activeMatch: 0 })
  ctxRef?.layout.refresh()
  ctxRef?.ui.notify()
  return true
}

function setQuery(query: string): void {
  setState({ query, matches: 0, activeMatch: 0 })
  const wc = activeWebContents()
  if (wc && !wc.isDestroyed()) {
    if (query.length === 0) {
      wc.stopFindInPage('clearSelection')
    } else {
      wc.findInPage(query, { findNext: false, forward: true })
    }
  }
  ctxRef?.ui.notify()
}

function step(forward: boolean): void {
  const wc = activeWebContents()
  if (!wc || !state().query) {
    return
  }
  wc.findInPage(state().query, { findNext: true, forward })
  ctxRef?.ui.notify()
}

export function registerFind(ctx: FeatureContext): void {
  ctxRef = ctx
  ctx.layout.registerRegion('top', () => {
    if (!state().open) {
      return 0
    }
    if (!getTabManager().getActiveTabId()) {
      return 0
    }
    return FIND_BAR_HEIGHT
  })
  ctx.view.register(() => ({ find: { ...state() } }))

  ctx.commands.register({
    id: 'find.open',
    title: 'Find in page',
    category: 'Find',
    defaultKeys: 'Cmd+F',
    scope: 'browser',
    schema: z.undefined(),
    run: () => openFind()
  })
  ctx.commands.register({
    id: 'find.close',
    title: 'Close find bar',
    category: 'Find',
    scope: 'any',
    schema: z.undefined(),
    run: () => closeFind()
  })
  ctx.commands.register({
    id: 'find.next',
    title: 'Next match',
    category: 'Find',
    defaultKeys: 'Cmd+G',
    scope: 'browser',
    schema: z.undefined(),
    run: () => {
      step(true)
      return true
    }
  })
  ctx.commands.register({
    id: 'find.prev',
    title: 'Previous match',
    category: 'Find',
    defaultKeys: 'Shift+Cmd+G',
    scope: 'browser',
    schema: z.undefined(),
    run: () => {
      step(false)
      return true
    }
  })
  ctx.commands.register({
    id: 'find.setQuery',
    title: 'Set find query',
    category: 'Find',
    scope: 'any',
    schema: z.object({ query: z.string() }),
    run: (args) => {
      setQuery(args.query)
      return true
    }
  })

  ctx.events.on('window.closed', (payload) => {
    states.delete((payload as { windowId: number }).windowId)
  })
  ctx.events.on('tab.view-created', (payload) => {
    const data = payload as { tabId: string; webContentsId: number; webContents: Electron.WebContents }
    data.webContents.on('found-in-page', (_event, result) => {
      withOwnerTab(data.webContents.id, (manager) => {
        if (manager.getActiveWebContents() !== data.webContents) {
          return
        }
        setState({ matches: result.matches, activeMatch: result.activeMatchOrdinal })
      })
    })
  })

  ctx.events.on('tab.activated', (payload) => {
    const data = payload as { tabId: string | null }
    if (!state().open) {
      return
    }
    if (!data.tabId) {
      closeFind()
      return
    }
    const wc = activeWebContents()
    if (wc && state().query) {
      wc.findInPage(state().query, { findNext: false, forward: true })
    }
  })

  ctx.events.on('tab.unloaded', () => {
    if (state().open && !getTabManager().getActiveTabId()) {
      closeFind()
    }
  })
  ctx.events.on('tab.closed', () => {
    if (state().open && !getTabManager().getActiveTabId()) {
      closeFind()
    }
  })
}
