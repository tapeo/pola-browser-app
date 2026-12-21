import { ipcMain } from 'electron'
import type { WebFrameMain } from 'electron'
import { z } from 'zod'
import type { MediaBarView, MediaInfo } from '@/shared/common/types'
import type { FeatureContext } from '@/shared/main/feature'
import { getTabManager } from '@/features/tabs/main'
import { getTabsSlice } from '@/features/tabs/main'
import {
  pickFrameState,
  playbackStartedAt,
  sameMediaInfo,
  selectMediaBarTab,
  type MediaFrameSnapshot,
  type MediaTabSnapshot
} from './selection'

const mediaSchema = z.object({
  muted: z.record(z.string(), z.boolean())
})

interface MediaSlice {
  muted: Record<string, boolean>
}

interface TabMediaState extends MediaFrameSnapshot {
  frame: WebFrameMain | null
}

const PIP_SCRIPT = `(function () {
  var vids = Array.prototype.slice.call(document.querySelectorAll('video'));
  var best = null;
  var score = -1;
  for (var i = 0; i < vids.length; i++) {
    var v = vids[i];
    var area = 0;
    try { var r = v.getBoundingClientRect(); area = r.width * r.height; } catch (e) {}
    var s = (!v.paused && !v.ended ? 1000000000 : 0) + area;
    if (s > score) { score = s; best = v; }
  }
  if (!best) { return false; }
  try { best.disablePictureInPicture = false; } catch (e) {}
  try { best.removeAttribute('disablePictureInPicture'); } catch (e) {}
  try {
    var p = best.requestPictureInPicture();
    if (p && p.catch) { p.catch(function () {}); }
  } catch (e) { return false; }
  return true;
})()`

let ctxRef: FeatureContext | null = null
let handle: { get(): MediaSlice; update(mutate: (draft: MediaSlice) => void): void } | null = null
const mediaByTab = new Map<string, Map<string, TabMediaState>>()
const audibleByTab = new Map<string, boolean>()
const audibleSinceByTab = new Map<string, number>()
const dismissedPlaybacks = new Map<string, number>()
const tabByWebContentsId = new Map<number, string>()

function frameKey(frame: WebFrameMain): string {
  return `${frame.processId}:${frame.routingId}`
}

function aliveFrameStates(tabId: string): TabMediaState[] {
  const frames = mediaByTab.get(tabId)
  if (!frames) {
    return []
  }
  const alive: TabMediaState[] = []
  for (const state of frames.values()) {
    if (state.frame && state.frame.isDestroyed()) {
      continue
    }
    alive.push(state)
  }
  return alive
}

function bestFrameState(tabId: string): TabMediaState | null {
  return pickFrameState(aliveFrameStates(tabId))
}

function makeTabSnapshot(tabId: string, activeTabId: string | null): MediaTabSnapshot | null {
  const manager = getTabManager()
  const tabs = getTabsSlice().tabs
  const record = tabs[tabId]
  if (!record) {
    return null
  }
  const runtime = manager.getRuntime(tabId)
  let audible = audibleByTab.get(tabId)
  if (audible === undefined) {
    audible = runtime.audible
  }
  return {
    tabId,
    loaded: runtime.loaded,
    active: tabId === activeTabId,
    dismissedPlaybackAt: dismissedPlaybacks.get(tabId) ?? null,
    audible,
    audibleSince: audibleSinceByTab.get(tabId) ?? null,
    lastActiveAt: record.lastActiveAt,
    frames: aliveFrameStates(tabId)
  }
}

export function hasPictureInPicture(tabId: string): boolean {
  const state = bestFrameState(tabId)
  return Boolean(state && state.info.hasVideo)
}

function getMediaBarView(): MediaBarView | null {
  const manager = getTabManager()
  const tabs = getTabsSlice().tabs
  const activeTabId = manager.getActiveTabId()
  const muted = handle ? handle.get().muted : {}
  const snapshots: MediaTabSnapshot[] = []
  for (const tabId of Object.keys(tabs)) {
    if (tabId === activeTabId) {
      continue
    }
    const snapshot = makeTabSnapshot(tabId, activeTabId)
    if (snapshot) {
      snapshots.push(snapshot)
    }
  }
  const selected = selectMediaBarTab(snapshots)
  if (!selected) {
    return null
  }
  const record = tabs[selected.tabId]
  if (!record) {
    return null
  }
  const info = selected.info
  let title = info.title
  if (!title) {
    title = record.title
  }
  if (!title) {
    title = record.url
  }
  return {
    tabId: selected.tabId,
    favicon: record.favicon,
    muted: Boolean(muted[selected.tabId]),
    title,
    artist: info.artist,
    artwork: info.artwork,
    playing: selected.playing,
    hasVideo: info.hasVideo,
    canPrev: info.canPrev,
    canNext: info.canNext
  }
}

function sendToFrame(tabId: string, command: string): boolean {
  const state = bestFrameState(tabId)
  if (!state || !state.frame) {
    return false
  }
  try {
    state.frame.send('pola:media:cmd', command)
    return true
  } catch {
    return false
  }
}

function targetTabId(argTabId?: string | null): string | null {
  if (argTabId && getTabsSlice().tabs[argTabId]) {
    return argTabId
  }
  const bar = getMediaBarView()
  if (bar) {
    return bar.tabId
  }
  return getTabManager().getActiveTabId()
}

function toggleMute(tabId: string): boolean {
  if (!handle) {
    return false
  }
  const current = Boolean(handle.get().muted[tabId])
  const next = !current
  handle.update((draft) => {
    if (next) {
      draft.muted[tabId] = true
    } else {
      delete draft.muted[tabId]
    }
  })
  const webContents = getTabManager().getWebContents(tabId)
  if (webContents && !webContents.isDestroyed()) {
    webContents.setAudioMuted(next)
  }
  ctxRef?.ui.notify()
  return true
}

function applyMuted(tabId: string): void {
  const muted = Boolean(handle?.get().muted[tabId])
  const webContents = getTabManager().getWebContents(tabId)
  if (webContents && !webContents.isDestroyed()) {
    webContents.setAudioMuted(muted)
  }
}

function runPip(tabId: string): boolean {
  const state = bestFrameState(tabId)
  if (!state || !state.frame) {
    return false
  }
  try {
    void state.frame.executeJavaScript(PIP_SCRIPT, true).catch(() => {
      return undefined
    })
    return true
  } catch {
    return false
  }
}

function clearTabMedia(tabId: string, webContentsId: number | null): void {
  if (webContentsId !== null) {
    tabByWebContentsId.delete(webContentsId)
  }
  mediaByTab.delete(tabId)
  audibleByTab.delete(tabId)
  audibleSinceByTab.delete(tabId)
  dismissedPlaybacks.delete(tabId)
}

export function registerMedia(ctx: FeatureContext): void {
  ctxRef = ctx
  const sliceHandle = ctx.store.register<MediaSlice>('media', {
    version: 1,
    schema: mediaSchema,
    createDefault: () => ({ muted: {} })
  })
  handle = sliceHandle

  ctx.view.register(() => ({
    mediaBar: getMediaBarView(),
    mutedTabs: handle ? { ...handle.get().muted } : {}
  }))

  ipcMain.on('pola:media:state', (event, rawPayload: unknown) => {
    const tabId = tabByWebContentsId.get(event.sender.id)
    if (!tabId) {
      return
    }
    const raw = rawPayload as Record<string, unknown>
    if (!raw || typeof raw !== 'object') {
      return
    }
    const info: MediaInfo = {
      title: typeof raw.title === 'string' ? raw.title : '',
      artist: typeof raw.artist === 'string' ? raw.artist : '',
      artwork: typeof raw.artwork === 'string' ? raw.artwork : '',
      playing: Boolean(raw.playing),
      hasVideo: Boolean(raw.hasVideo),
      canPrev: Boolean(raw.canPrev),
      canNext: Boolean(raw.canNext)
    }
    const frame = event.senderFrame ?? null
    if (!frame) {
      return
    }
    let frames = mediaByTab.get(tabId)
    if (!frames) {
      frames = new Map()
      mediaByTab.set(tabId, frames)
    }
    const key = frameKey(frame)
    const previous = frames.get(key)
    const now = Date.now()
    let playingSince: number | null = null
    if (info.playing) {
      if (previous && previous.info.playing && previous.playingSince !== null) {
        playingSince = previous.playingSince
      } else {
        playingSince = now
      }
    }
    frames.set(key, {
      info,
      frame,
      updatedAt: now,
      playingSince
    })
    if (!previous || previous.frame !== frame || !sameMediaInfo(previous.info, info)) {
      ctx.ui.notify()
    }
  })

  ctx.events.on('tab.view-created', (payload) => {
    const data = payload as { tabId: string; webContentsId: number }
    tabByWebContentsId.set(data.webContentsId, data.tabId)
    audibleByTab.set(data.tabId, false)
    audibleSinceByTab.delete(data.tabId)
    applyMuted(data.tabId)
  })
  ctx.events.on('tab.view-destroyed', (payload) => {
    const data = payload as { tabId: string; webContentsId: number }
    clearTabMedia(data.tabId, data.webContentsId)
  })
  ctx.events.on('tab.closed', (payload) => {
    const data = payload as { tabId: string }
    clearTabMedia(data.tabId, null)
  })
  ctx.events.on('tab.navigated', (payload) => {
    const data = payload as { tabId: string; isInPage?: boolean }
    if (data.isInPage) {
      return
    }
    mediaByTab.delete(data.tabId)
    audibleByTab.set(data.tabId, false)
    audibleSinceByTab.delete(data.tabId)
    dismissedPlaybacks.delete(data.tabId)
    ctx.ui.notify()
  })
  ctx.events.on('tab.audible-changed', (payload) => {
    const data = payload as { tabId: string; audible: boolean }
    const previous = audibleByTab.get(data.tabId) ?? false
    audibleByTab.set(data.tabId, data.audible)
    if (data.audible) {
      if (!previous) {
        audibleSinceByTab.set(data.tabId, Date.now())
      }
    } else {
      audibleSinceByTab.delete(data.tabId)
    }
    ctx.ui.notify()
  })
  ctx.events.on('tab.activated', () => {
    ctx.ui.notify()
  })

  ctx.commands.register({
    id: 'media.muteToggle',
    title: 'Mute or unmute tab',
    category: 'Media',
    schema: z.object({ tabId: z.string().optional() }).optional(),
    run: (args) => {
      const target = args?.tabId ?? getTabManager().getActiveTabId()
      if (!target) {
        return false
      }
      return toggleMute(target)
    }
  })
  ctx.commands.register({
    id: 'media.playPause',
    title: 'Play or pause',
    category: 'Media',
    schema: z.object({ tabId: z.string().optional() }).optional(),
    run: (args) => {
      const target = targetTabId(args?.tabId)
      if (!target) {
        return false
      }
      return sendToFrame(target, 'playpause')
    }
  })
  ctx.commands.register({
    id: 'media.next',
    title: 'Next track',
    category: 'Media',
    schema: z.object({ tabId: z.string().optional() }).optional(),
    run: (args) => {
      const target = targetTabId(args?.tabId)
      if (!target) {
        return false
      }
      return sendToFrame(target, 'next')
    }
  })
  ctx.commands.register({
    id: 'media.prev',
    title: 'Previous track',
    category: 'Media',
    schema: z.object({ tabId: z.string().optional() }).optional(),
    run: (args) => {
      const target = targetTabId(args?.tabId)
      if (!target) {
        return false
      }
      return sendToFrame(target, 'prev')
    }
  })
  ctx.commands.register({
    id: 'media.pip',
    title: 'Picture-in-Picture',
    category: 'Media',
    defaultKeys: 'Alt+Cmd+P',
    scope: 'browser',
    schema: z.object({ tabId: z.string().optional() }).optional(),
    run: (args) => {
      if (args?.tabId) {
        return runPip(args.tabId)
      }
      const manager = getTabManager()
      const activeTabId = manager.getActiveTabId()
      if (activeTabId) {
        const activeState = bestFrameState(activeTabId)
        if (activeState && activeState.info.hasVideo) {
          return runPip(activeTabId)
        }
      }
      const bar = getMediaBarView()
      if (bar) {
        return runPip(bar.tabId)
      }
      if (activeTabId) {
        return runPip(activeTabId)
      }
      return false
    }
  })
  ctx.commands.register({
    id: 'media.dismiss',
    title: 'Hide media bar',
    category: 'Media',
    scope: 'any',
    schema: z.object({ tabId: z.string() }),
    run: (args) => {
      const snapshot = makeTabSnapshot(args.tabId, getTabManager().getActiveTabId())
      if (snapshot) {
        const startedAt = playbackStartedAt(snapshot)
        if (startedAt !== null) {
          dismissedPlaybacks.set(args.tabId, startedAt)
        }
      }
      ctx.ui.notify()
      return true
    }
  })
}

export function startMedia(): void {
  if (!handle) {
    return
  }
  const muted = handle.get().muted
  const tabs = getTabsSlice().tabs
  if (!Object.keys(muted).some((tabId) => !tabs[tabId])) {
    return
  }
  handle.update((draft) => {
    for (const tabId of Object.keys(draft.muted)) {
      if (!getTabsSlice().tabs[tabId]) {
        delete draft.muted[tabId]
      }
    }
  })
}
