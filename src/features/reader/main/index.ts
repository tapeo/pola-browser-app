import { readFile } from 'node:fs/promises'
import { ipcMain, type ContextMenuParams, type IpcMainEvent, type IpcMainInvokeEvent, type WebContents } from 'electron'
import { z } from 'zod'
import type { ReaderView } from '@/shared/common/types'
import type { FeatureContext } from '@/shared/main/feature'
import { mainOutPath } from '@/shared/main/app-paths'
import { mainLocale, t } from '@/shared/main/i18n'
import type { SliceHandle } from '@/shared/main/store'
import { getCurrentWindowId } from '@/features/shell/main'
import { getTabManagerForWindow, getTabManagers, onTabManagerCreated, withOwnerTab } from '@/features/tabs/main'
import {
  READER_CHECK_CHANNEL,
  READER_CLOSE_CHANNEL,
  READER_OPEN_CHANNEL,
  READER_PREFS_CHANNEL,
  READER_SOURCE_CHANNEL,
  READER_STATE_CHANNEL
} from '../shared/channels'
import { defaultReaderPrefs, readerPrefsSchema } from '../shared/schema'
import type { ReaderOpenRequest, ReaderPrefs } from '../shared/types'
import { readerLabels } from './labels'
import { ReaderStates } from './state'

const states = new ReaderStates()
let source: Promise<string> | null = null

function activeContents(): WebContents | null {
  const contents = getTabManagerForWindow(getCurrentWindowId())?.getActiveWebContents()
  if (!contents || contents.isDestroyed()) {
    return null
  }
  return contents
}

function activeView(): ReaderView {
  const contents = activeContents()
  if (!contents) {
    return { available: false, open: false }
  }
  return states.get(contents.id)
}

function toggle(contents: WebContents, prefs: ReaderPrefs): boolean {
  if (states.get(contents.id).open) {
    contents.send(READER_CLOSE_CHANNEL)
    return true
  }
  if (!/^https?:/i.test(contents.getURL())) {
    return false
  }
  const request: ReaderOpenRequest = { locale: mainLocale(), labels: readerLabels(), prefs }
  contents.focus()
  contents.send(READER_OPEN_CHANNEL, request)
  return true
}

function contextMenuItems(
  contents: WebContents,
  params: ContextMenuParams,
  prefs: ReaderPrefs
): Electron.MenuItemConstructorOptions[] {
  const state = states.get(contents.id)
  const onPageBackground = !params.isEditable && !params.linkURL && !params.selectionText && params.mediaType === 'none'
  if (!onPageBackground || (!state.available && !state.open)) {
    return []
  }
  let label = t('Reading view')
  if (state.open) {
    label = t('Exit reading view')
  }
  return [{ label, click: () => void toggle(contents, prefs) }]
}

function fromTabMainFrame(event: IpcMainEvent | IpcMainInvokeEvent): boolean {
  return event.senderFrame === event.sender.mainFrame && withOwnerTab(event.sender.id, () => true) === true
}

function readSource(): Promise<string> {
  if (!source) {
    source = readFile(mainOutPath('preload', 'reader.js'), 'utf8')
  }
  return source
}

function installIpc(ctx: FeatureContext, prefs: SliceHandle<ReaderPrefs>): void {
  ipcMain.on(READER_STATE_CHANNEL, (event, report: unknown) => {
    if (fromTabMainFrame(event) && states.report(event.sender.id, report)) {
      ctx.ui.notify()
    }
  })
  ipcMain.on(READER_PREFS_CHANNEL, (event, raw: unknown) => {
    const parsed = readerPrefsSchema.safeParse(raw)
    if (fromTabMainFrame(event) && parsed.success) {
      prefs.set(parsed.data)
    }
  })
  ipcMain.handle(READER_SOURCE_CHANNEL, (event) => {
    if (!fromTabMainFrame(event)) {
      return null
    }
    return readSource()
  })
}

function watchTabs(ctx: FeatureContext): void {
  ctx.events.on('tab.view-created', (payload) => {
    const { webContents } = payload as { webContents: WebContents }
    const reset = (): void => {
      if (states.reset(webContents.id)) {
        ctx.ui.notify()
      }
    }
    webContents.on('did-navigate', reset)
    webContents.on('render-process-gone', reset)
  })
  ctx.events.on('tab.view-destroyed', (payload) => {
    states.reset((payload as { webContentsId: number }).webContentsId)
  })
  ctx.events.on('tab.navigated', (payload) => {
    const { tabId, isInPage } = payload as { tabId: string; isInPage: boolean }
    if (!isInPage) {
      return
    }
    for (const manager of getTabManagers()) {
      manager.getWebContents(tabId)?.send(READER_CHECK_CHANNEL)
    }
  })
}

export function registerReader(ctx: FeatureContext): void {
  const prefs = ctx.store.register<ReaderPrefs>('reader', {
    version: 1,
    schema: readerPrefsSchema,
    createDefault: defaultReaderPrefs
  })

  ctx.view.register(() => ({ reader: activeView() }))

  ctx.commands.register({
    id: 'reader.toggle',
    title: 'Reading view',
    category: 'Navigation',
    defaultKeys: 'Alt+Cmd+R',
    scope: 'browser',
    schema: z.undefined(),
    run: () => {
      const contents = activeContents()
      if (!contents) {
        return false
      }
      return toggle(contents, prefs.get())
    }
  })
  ctx.commands.register({
    id: 'reader.close',
    title: 'Close reading view',
    category: 'Navigation',
    scope: 'any',
    schema: z.undefined(),
    run: () => {
      activeContents()?.send(READER_CLOSE_CHANNEL)
      return true
    }
  })

  const addMenuHook = (manager: ReturnType<typeof getTabManagers>[number]): void => {
    manager.addPageContextMenuHook((contents, params) => contextMenuItems(contents, params, prefs.get()))
  }
  for (const manager of getTabManagers()) {
    addMenuHook(manager)
  }
  onTabManagerCreated(addMenuHook)

  installIpc(ctx, prefs)
  watchTabs(ctx)
}
