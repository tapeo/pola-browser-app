import { ipcMain } from 'electron'
import type { WebFrameMain } from 'electron'
import { z } from 'zod'
import type { MediaBarView, MediaInfo } from '@/shared/common/types'
import type { FeatureContext } from '@/shared/main/feature'
import { getTabManager } from '@/features/tabs/main'
import { getTabsSlice } from '@/features/tabs/main'

const mediaSchema = z.object({
  muted: z.record(z.string(), z.boolean())
})

interface MediaSlice {
  muted: Record<string, boolean>
}

interface TabMediaState {
  info: MediaInfo
  frame: WebFrameMain | null
  updatedAt: number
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
const dismissedTabs = new Set<string>()
const tabByWebContentsId = new Map<number, string>()

function defaultInfo(): MediaInfo {
  return {
    title: '',
    artist: '',
    artwork: '',
    playing: false,
    hasVideo: false,
    canPrev: false,
    canNext: false
  }
}

function sameMediaInfo(left: MediaInfo, right: MediaInfo): boolean {
  return (
    left.title === right.title &&
    left.artist === right.artist &&
    left.artwork === right.artwork &&
    left.playing === right.playing &&
    left.hasVideo === right.hasVideo &&
    left.canPrev === right.canPrev &&
    left.canNext === right.canNext
  )
}

function isFresh(state: TabMediaState | null | undefined): boolean {
  if (!state) {
    return false
  }
  return Date.now() - state.updatedAt < 15000
}

function frameKey(frame: WebFrameMain): string {
  return `${frame.processId}:${frame.routingId}`
}

function bestFrameState(tabId: string): TabMediaState | null {
  const frames = mediaByTab.get(tabId)
  if (!frames) {
    return null
  }
  let best: TabMediaState | null = null
  let bestScore = -1
  for (const state of frames.values()) {
    if (state.frame && state.frame.isDestroyed()) {
      continue
    }
    const media = state.info.hasVideo || state.info.playing ? 2000000 : 0
    const score = media + (isFresh(state) ? 1000000 : 0) + state.updatedAt
    if (score > bestScore) {
      bestScore = score
      best = state
    }
  }
  return best
}

export function hasPictureInPicture(tabId: string): boolean {
  const state = bestFrameState(tabId)
  return Boolean(state && isFresh(state) && state.info.hasVideo)
}

function getMediaBarView(): MediaBarView | null {
  const manager = getTabManager()
  const tabs = getTabsSlice().tabs
  const activeTabId = manager.getActiveTabId()
  const muted = handle ? handle.get().muted : {}
  let bestId: string | null = null
  let bestScore = -1
  for (const tabId of Object.keys(tabs)) {
    if (tabId === activeTabId) {
      continue
    }
    if (dismissedTabs.has(tabId)) {
      continue
    }
    const runtime = manager.getRuntime(tabId)
    if (!runtime.loaded) {
      continue
    }
    const state = bestFrameState(tabId)
    const fresh = isFresh(state)
    const audible = audibleByTab.get(tabId) ?? runtime.audible
    const playing = fresh ? state?.info.playing || false : audible
    if (!audible && !playing) {
      continue
    }
    const record = tabs[tabId]
    const time = state ? state.updatedAt : record.lastActiveAt
    const score = time
    if (score > bestScore) {
      bestScore = score
      bestId = tabId
    }
  }
  if (!bestId) {
    return null
  }
  const record = tabs[bestId]
  if (!record) {
    return null
  }
  const state = bestFrameState(bestId)
  const fresh = isFresh(state)
  const info = fresh && state ? state.info : defaultInfo()
  const audible = audibleByTab.get(bestId) ?? manager.getRuntime(bestId).audible
  const title = info.title || record.title || record.url
  return {
    tabId: bestId,
    favicon: record.favicon,
    muted: Boolean(muted[bestId]),
    title,
    artist: info.artist,
    artwork: info.artwork,
    playing: audible || info.playing,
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
  if (!next) {
    dismissedTabs.delete(tabId)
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
    let payload = rawPayload as Record<string, unknown>
    if (!payload || typeof payload !== 'object') {
      return
    }
    const info: MediaInfo = {
      title: typeof payload.title === 'string' ? payload.title : '',
      artist: typeof payload.artist === 'string' ? payload.artist : '',
      artwork: typeof payload.artwork === 'string' ? payload.artwork : '',
      playing: Boolean(payload.playing),
      hasVideo: Boolean(payload.hasVideo),
      canPrev: Boolean(payload.canPrev),
      canNext: Boolean(payload.canNext)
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
    frames.set(key, {
      info,
      frame,
      updatedAt: Date.now()
    })
    if (!previous || previous.frame !== frame || !sameMediaInfo(previous.info, info)) {
      ctx.ui.notify()
    }
  })

  ctx.events.on('tab.view-created', (payload) => {
    const data = payload as { tabId: string; webContentsId: number }
    tabByWebContentsId.set(data.webContentsId, data.tabId)
    audibleByTab.set(data.tabId, false)
    applyMuted(data.tabId)
  })
  ctx.events.on('tab.view-destroyed', (payload) => {
    const data = payload as { tabId: string; webContentsId: number }
    tabByWebContentsId.delete(data.webContentsId)
    mediaByTab.delete(data.tabId)
    audibleByTab.delete(data.tabId)
    dismissedTabs.delete(data.tabId)
  })
  ctx.events.on('tab.closed', (payload) => {
    const data = payload as { tabId: string }
    mediaByTab.delete(data.tabId)
    audibleByTab.delete(data.tabId)
    dismissedTabs.delete(data.tabId)
  })
  ctx.events.on('tab.audible-changed', (payload) => {
    const data = payload as { tabId: string; audible: boolean }
    audibleByTab.set(data.tabId, data.audible)
    if (data.audible) {
      dismissedTabs.delete(data.tabId)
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
        if (activeState && activeState.info.hasVideo && isFresh(activeState)) {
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
      sendToFrame(args.tabId, 'pause')
      dismissedTabs.add(args.tabId)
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
