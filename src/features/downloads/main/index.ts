import fs from 'node:fs'
import path from 'node:path'
import { app, shell } from 'electron'
import type { DownloadItem, Session, WebContents } from 'electron'
import { z } from 'zod'
import { MAX_DOWNLOADS } from '@/shared/common/constants'
import { newId } from '@/shared/common/ids'
import { isPrivateProfileId } from '@/shared/common/profiles'
import { platformCopy } from '@/shared/common/platform'
import { mainLocale, t } from '@/shared/main/i18n'
import type { DownloadItemView, DownloadState } from '@/shared/common/types'
import type { FeatureContext } from '@/shared/main/feature'
import { showMessage } from '@/shared/main/dialogs'
import { getMainWindow, getSettings } from '@/features/shell/main'
import { reservedPathKey, resolveUniqueDownloadPath } from './paths'
import { chooseDownloadPath } from './prompt'
import { toggleDownloadsWindow } from './window'
import { downloadsDriver } from './platform'
import { projectDownloadsForPersistence } from './projection'

const downloadsSchema = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      profileId: z.string(),
      url: z.string(),
      filename: z.string(),
      path: z.string(),
      state: z.enum(['progressing', 'paused', 'completed', 'cancelled', 'interrupted']),
      receivedBytes: z.number(),
      totalBytes: z.number(),
      startedAt: z.number(),
      endedAt: z.number().nullable(),
      icon: z.string().optional()
    })
  )
})

interface DownloadsSlice {
  items: DownloadItemView[]
}

let ctxRef: FeatureContext | null = null
let handle: { get(): DownloadsSlice; update(mutate: (draft: DownloadsSlice) => void): void } | null = null
const activeDownloads = new Map<string, { item: DownloadItem; profileId: string }>()
const reservedPaths = new Set<string>()

function getItems(): DownloadItemView[] {
  if (!handle) {
    return []
  }
  return handle.get().items
}

function updateItem(id: string, mutate: (item: DownloadItemView) => void): void {
  handle?.update((draft) => {
    const found = draft.items.find((item) => item.id === id)
    if (found) {
      mutate(found)
    }
  })
}

function addItem(item: DownloadItemView): void {
  handle?.update((draft) => {
    draft.items.unshift(item)
    if (draft.items.length > MAX_DOWNLOADS) {
      draft.items = draft.items.slice(0, MAX_DOWNLOADS)
    }
  })
}

function uniquePath(dir: string, filename: string): string {
  return resolveUniqueDownloadPath(dir, filename, downloadsDriver.platform, reservedPaths)
}

function mapState(item: DownloadItem, electronState: string): DownloadState {
  if (electronState === 'completed') {
    return 'completed'
  }
  if (electronState === 'cancelled') {
    return 'cancelled'
  }
  if (electronState === 'interrupted') {
    return 'interrupted'
  }
  if (item.isPaused()) {
    return 'paused'
  }
  return 'progressing'
}

function updateDockProgress(): void {
  const windowRef = getMainWindow()
  if (!windowRef || windowRef.isDestroyed()) {
    return
  }
  let totalBytes = 0
  let receivedBytes = 0
  let hasPaused = false
  for (const item of getItems()) {
    if (item.state !== 'progressing' && item.state !== 'paused') {
      continue
    }
    totalBytes += item.totalBytes
    receivedBytes += item.receivedBytes
    if (item.state === 'paused') {
      hasPaused = true
    }
  }
  if (totalBytes <= 0) {
    windowRef.setProgressBar(-1)
    return
  }
  if (hasPaused) {
    windowRef.setProgressBar(receivedBytes / totalBytes, { mode: 'paused' })
    return
  }
  windowRef.setProgressBar(receivedBytes / totalBytes)
}

function attachToSession(profileId: string, profileSession: Session): void {
  profileSession.on('will-download', (_event, item: DownloadItem, webContents: WebContents) => {
    const settings = getSettings()
    let directory = settings.downloadDir || app.getPath('downloads')
    if (!fs.existsSync(directory)) {
      try {
        fs.mkdirSync(directory, { recursive: true })
      } catch {
        directory = app.getPath('downloads')
      }
    }
    const candidate = uniquePath(directory, item.getFilename())
    const chosen = chooseDownloadPath(item, directory, candidate, settings.downloadPrompt, webContents)
    if (!chosen) {
      item.cancel()
      return
    }
    const savePath = chosen
    reservedPaths.add(reservedPathKey(savePath, downloadsDriver.platform))
    item.setSavePath(savePath)
    const id = newId('dl')
    activeDownloads.set(id, { item, profileId })
    addItem({
      id,
      profileId,
      url: item.getURL(),
      filename: path.basename(savePath),
      path: savePath,
      state: 'progressing',
      receivedBytes: 0,
      totalBytes: item.getTotalBytes(),
      startedAt: Date.now(),
      endedAt: null,
      icon: ''
    })
    void app.getFileIcon(savePath, { size: 'normal' }).then((icon) => {
      const dataUrl = icon.toDataURL()
      updateItem(id, (entry) => {
        entry.icon = dataUrl
      })
      ctxRef?.ui.notify()
    }).catch(() => {
      return undefined
    })
    let lastProgressAt = 0
    item.on('updated', (_event, state) => {
      if (!activeDownloads.has(id)) {
        return
      }
      const now = Date.now()
      const mapped = mapState(item, state)
      if (mapped === 'progressing' && now - lastProgressAt < 250) {
        return
      }
      lastProgressAt = now
      updateItem(id, (entry) => {
        entry.state = mapped
        entry.receivedBytes = item.getReceivedBytes()
        entry.totalBytes = item.getTotalBytes()
      })
      updateDockProgress()
      ctxRef?.ui.notify()
    })
    item.once('done', (_event, state) => {
      activeDownloads.delete(id)
      reservedPaths.delete(reservedPathKey(savePath, downloadsDriver.platform))
      const finalPath = item.getSavePath()
      reservedPaths.delete(reservedPathKey(finalPath, downloadsDriver.platform))
      updateItem(id, (entry) => {
        entry.state = mapState(item, state)
        entry.receivedBytes = item.getReceivedBytes()
        entry.totalBytes = item.getTotalBytes()
        entry.path = finalPath
        entry.filename = path.basename(finalPath)
        entry.endedAt = Date.now()
      })
      updateDockProgress()
      if (state === 'completed') {
        void app.getFileIcon(finalPath, { size: 'normal' }).then((icon) => {
          const dataUrl = icon.toDataURL()
          updateItem(id, (entry) => {
            entry.icon = dataUrl
          })
          ctxRef?.ui.notify()
        }).catch(() => {
          return undefined
        })
      }
      if (state === 'completed') {
        downloadsDriver.notifyDownloadCompleted(finalPath)
      }
      ctxRef?.ui.notify()
    })
    updateDockProgress()
    ctxRef?.ui.notify()
  })
}

function getItem(id: string): DownloadItemView | undefined {
  return getItems().find((item) => item.id === id)
}

export function registerDownloads(ctx: FeatureContext): void {
  ctxRef = ctx
  let quitConfirmed = false
  let quitPromptOpen = false
  app.on('before-quit', (event) => {
    if (process.env.POLA_E2E === '1' || quitConfirmed || quitPromptOpen) {
      return
    }
    if (activeDownloads.size === 0) {
      return
    }
    event.preventDefault()
    quitPromptOpen = true
    const count = activeDownloads.size
    let detail = t('{count} downloads will stop and show as interrupted.', { count })
    if (count === 1) {
      detail = t('{count} download will stop and show as interrupted.', { count })
    }
    void showMessage(getMainWindow(), {
      type: 'warning',
      message: t('Quit Pola while downloads are in progress?'),
      detail,
      buttons: [t('Quit'), t('Cancel')],
      defaultId: 1,
      cancelId: 1
    }).then((result) => {
      quitPromptOpen = false
      if (result.response === 0) {
        quitConfirmed = true
        app.quit()
      }
    })
  })
  const sliceHandle = ctx.store.register<DownloadsSlice>('downloads', {
    version: 1,
    schema: downloadsSchema,
    createDefault: () => ({ items: [] }),
    project: (slice) => ({ items: projectDownloadsForPersistence(slice.items) })
  })
  handle = sliceHandle

  ctx.view.register(() => ({ downloads: getItems() }))

  ctx.events.on('profile.session-created', (payload) => {
    const data = payload as { profileId: string; session: Session }
    attachToSession(data.profileId, data.session)
  })
  ctx.events.on('profile.session-ended', (payload) => {
    const data = payload as { profileId?: string }
    if (!isPrivateProfileId(data.profileId)) {
      return
    }
    for (const entry of activeDownloads.values()) {
      if (!isPrivateProfileId(entry.profileId)) {
        continue
      }
      try {
        entry.item.cancel()
      } catch {}
    }
    handle?.update((draft) => {
      draft.items = draft.items.filter((item) => !isPrivateProfileId(item.profileId))
    })
    updateDockProgress()
    ctxRef?.ui.notify()
  })

  ctx.commands.register({
    id: 'downloads.togglePanel',
    title: 'Show or hide downloads',
    category: 'Downloads',
    defaultKeys: 'Alt+Cmd+L',
    scope: 'any',
    schema: z.undefined(),
    run: () => {
      toggleDownloadsWindow()
      return true
    }
  })
  ctx.commands.register({
    id: 'downloads.openFolder',
    title: 'Open download folder',
    category: 'Downloads',
    scope: 'any',
    schema: z.undefined(),
    run: async () => {
      const error = await shell.openPath(getSettings().downloadDir)
      return error === ''
    }
  })
  ctx.commands.register({
    id: 'downloads.pause',
    title: 'Pause download',
    category: 'Downloads',
    scope: 'any',
    schema: z.object({ id: z.string() }),
    run: (args) => {
      const entry = activeDownloads.get(args.id)
      if (!entry || entry.item.isPaused()) {
        return false
      }
      entry.item.pause()
      updateItem(args.id, (entry) => {
        entry.state = 'paused'
      })
      updateDockProgress()
      return true
    }
  })
  ctx.commands.register({
    id: 'downloads.resume',
    title: 'Resume download',
    category: 'Downloads',
    scope: 'any',
    schema: z.object({ id: z.string() }),
    run: (args) => {
      const entry = activeDownloads.get(args.id)
      if (!entry) {
        return false
      }
      entry.item.resume()
      updateItem(args.id, (entry) => {
        entry.state = 'progressing'
      })
      updateDockProgress()
      return true
    }
  })
  ctx.commands.register({
    id: 'downloads.cancel',
    title: 'Cancel download',
    category: 'Downloads',
    scope: 'any',
    schema: z.object({ id: z.string() }),
    run: (args) => {
      const entry = activeDownloads.get(args.id)
      if (!entry) {
        return false
      }
      entry.item.cancel()
      return true
    }
  })
  ctx.commands.register({
    id: 'downloads.open',
    title: 'Open file',
    category: 'Downloads',
    scope: 'any',
    schema: z.object({ id: z.string() }),
    run: async (args) => {
      const entry = getItem(args.id)
      if (!entry || entry.state !== 'completed') {
        return false
      }
      const error = await shell.openPath(entry.path)
      return error === ''
    }
  })
  ctx.commands.register({
    id: 'downloads.reveal',
    title: `Show in ${platformCopy(downloadsDriver.platform, mainLocale()).fileManager}`,
    category: 'Downloads',
    scope: 'any',
    schema: z.object({ id: z.string() }),
    run: async (args) => {
      const entry = getItem(args.id)
      if (!entry) {
        return false
      }
      if (fs.existsSync(entry.path)) {
        shell.showItemInFolder(entry.path)
        return true
      }
      const error = await shell.openPath(path.dirname(entry.path))
      return error === ''
    }
  })
  ctx.commands.register({
    id: 'downloads.remove',
    title: 'Remove from history',
    category: 'Downloads',
    scope: 'any',
    schema: z.object({ id: z.string() }),
    run: (args) => {
      if (activeDownloads.has(args.id)) {
        return false
      }
      handle?.update((draft) => {
        draft.items = draft.items.filter((item) => item.id !== args.id)
      })
      return true
    }
  })
  ctx.commands.register({
    id: 'downloads.clear',
    title: 'Clear download history',
    category: 'Downloads',
    scope: 'any',
    schema: z.undefined(),
    run: () => {
      handle?.update((draft) => {
        draft.items = draft.items.filter((item) => item.state === 'progressing' || item.state === 'paused')
      })
      return true
    }
  })
}

export function startDownloads(): void {
  if (!handle) {
    return
  }
  const items = handle.get().items
  if (!items.some((item) => item.state === 'progressing' || item.state === 'paused')) {
    return
  }
  handle.update((draft) => {
    for (const item of draft.items) {
      if (item.state === 'progressing' || item.state === 'paused') {
        item.state = 'interrupted'
        item.endedAt = Date.now()
      }
    }
  })
}
