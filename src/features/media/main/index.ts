import { ipcMain } from 'electron'
import type { WebFrameMain } from 'electron'
import { z } from 'zod'
import type { MediaBarView, MediaInfo } from '@/shared/common/types'
import type { FeatureContext } from '@/shared/main/feature'
import { getTabManager, withOwnerTab } from '@/features/tabs/main'
import { getTabsSlice } from '@/features/tabs/main'
import { isPrivateProfileId } from '@/shared/common/profiles'
import {
  isAudioOnly,
  pickFrameState,
  playbackCanOpenSession,
  sameMediaInfo,
  selectMediaBarTab,
  tabKeepsSession,
  tabPlayingWithSound,
  type MediaFrameSnapshot,
  type MediaSessionSnapshot,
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

interface SessionState {
  opened: boolean
  dismissed: boolean
  audioOnly: boolean
  activityAt: number
  visibleAfter: number
  wasPlaying: boolean
  pendingSince: number | null
  pendingTimer: ReturnType<typeof setTimeout> | null
  missingTimer: ReturnType<typeof setTimeout> | null
  visibleTimer: ReturnType<typeof setTimeout> | null
}

const SESSION_OPEN_DELAY_MS = 1000
const SESSION_MISSING_GRACE_MS = 3000
const SESSION_OPEN_DELAY_AUDIO_ONLY_MS = 5000
const SESSION_MISSING_GRACE_AUDIO_ONLY_MS = 30000
const TAB_SWITCH_SHOW_DELAY_MS = 500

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
let lastActiveByWindow = new Map<number, string | null>()
const mediaByTab = new Map<string, Map<string, TabMediaState>>()
const audibleByTab = new Map<string, boolean>()
const sessions = new Map<string, SessionState>()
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

function makeTabSnapshot(tabId: string): MediaTabSnapshot | null {
  const tabs = getTabsSlice().tabs
  const record = tabs[tabId]
  if (!record) {
    return null
  }
  const manager = getTabManager()
  const runtime = manager.getRuntime(tabId)
  let audible = audibleByTab.get(tabId)
  if (audible === undefined) {
    audible = runtime.audible
  }
  const state = sessions.get(tabId)
  let session: MediaSessionSnapshot | null = null
  if (state && state.opened) {
    session = {
      dismissed: state.dismissed,
      activityAt: state.activityAt,
      visibleAfter: state.visibleAfter
    }
  }
  const frames = aliveFrameStates(tabId)
  let pictureInPicture = false
  for (const frame of frames) {
    if (frame.pictureInPicture) {
      pictureInPicture = true
      break
    }
  }
  return {
    tabId,
    loaded: runtime.loaded,
    active: tabId === manager.getActiveTabId(),
    pictureInPicture,
    audible,
    lastActiveAt: record.lastActiveAt,
    frames,
    session
  }
}

function clearSessionTimers(state: SessionState): void {
  if (state.pendingTimer !== null) {
    clearTimeout(state.pendingTimer)
    state.pendingTimer = null
  }
  if (state.missingTimer !== null) {
    clearTimeout(state.missingTimer)
    state.missingTimer = null
  }
  if (state.visibleTimer !== null) {
    clearTimeout(state.visibleTimer)
    state.visibleTimer = null
  }
}

function endSession(tabId: string): void {
  const state = sessions.get(tabId)
  if (!state) {
    return
  }
  clearSessionTimers(state)
  sessions.delete(tabId)
}

function createSessionState(): SessionState {
  return {
    opened: false,
    dismissed: false,
    audioOnly: false,
    activityAt: 0,
    visibleAfter: 0,
    wasPlaying: false,
    pendingSince: null,
    pendingTimer: null,
    missingTimer: null,
    visibleTimer: null
  }
}

function clearPending(tabId: string, state: SessionState): void {
  if (state.pendingTimer !== null) {
    clearTimeout(state.pendingTimer)
    state.pendingTimer = null
  }
  state.pendingSince = null
  if (!state.opened) {
    clearSessionTimers(state)
    sessions.delete(tabId)
  }
}

function syncTabSession(tabId: string): void {
  const snapshot = makeTabSnapshot(tabId)
  if (!snapshot || !snapshot.loaded) {
    endSession(tabId)
    return
  }
  const existing = sessions.get(tabId)
  if (existing && existing.opened) {
    if (existing.dismissed) {
      return
    }
    const nowPlaying = tabPlayingWithSound(snapshot)
    if (nowPlaying && !existing.wasPlaying && !existing.audioOnly) {
      existing.activityAt = Date.now()
    }
    existing.wasPlaying = nowPlaying
    if (tabKeepsSession(snapshot)) {
      if (existing.missingTimer !== null) {
        clearTimeout(existing.missingTimer)
        existing.missingTimer = null
      }
      return
    }
    if (existing.missingTimer === null) {
      existing.missingTimer = setTimeout(() => {
        const current = sessions.get(tabId)
        if (current) {
          current.missingTimer = null
        }
        const latest = makeTabSnapshot(tabId)
        if (!latest || !latest.loaded || !tabKeepsSession(latest)) {
          endSession(tabId)
        }
        ctxRef?.ui.notify()
      }, existing.audioOnly ? SESSION_MISSING_GRACE_AUDIO_ONLY_MS : SESSION_MISSING_GRACE_MS)
    }
    return
  }
  let state = existing
  if (!state) {
    state = createSessionState()
    sessions.set(tabId, state)
  }
  if (!playbackCanOpenSession(snapshot)) {
    clearPending(tabId, state)
    return
  }
  if (state.pendingSince === null) {
    state.pendingSince = Date.now()
  }
  if (state.pendingTimer !== null) {
    return
  }
  state.pendingTimer = setTimeout(() => {
    const current = sessions.get(tabId)
    if (!current) {
      return
    }
    current.pendingTimer = null
    const latest = makeTabSnapshot(tabId)
    if (!latest || !latest.loaded || !playbackCanOpenSession(latest)) {
      clearPending(tabId, current)
      return
    }
    current.opened = true
    current.pendingSince = null
    current.audioOnly = isAudioOnly(latest)
    current.activityAt = Date.now()
    current.wasPlaying = true
    current.dismissed = false
    ctxRef?.ui.notify()
  }, isAudioOnly(snapshot) ? SESSION_OPEN_DELAY_AUDIO_ONLY_MS : SESSION_OPEN_DELAY_MS)
}

function scheduleVisibleAfter(tabId: string, state: SessionState): void {
  if (state.visibleTimer !== null) {
    clearTimeout(state.visibleTimer)
  }
  state.visibleAfter = Date.now() + TAB_SWITCH_SHOW_DELAY_MS
  state.visibleTimer = setTimeout(() => {
    const current = sessions.get(tabId)
    if (current) {
      current.visibleTimer = null
    }
    ctxRef?.ui.notify()
  }, TAB_SWITCH_SHOW_DELAY_MS)
}

export function hasPictureInPicture(tabId: string): boolean {
  const state = bestFrameState(tabId)
  return Boolean(state && state.info.hasVideo)
}

function getMediaBarView(): MediaBarView | null {
  if (ctxRef && ctxRef.layout.compute().htmlFullScreen) {
    return null
  }
  const tabs = getTabsSlice().tabs
  const muted = handle ? handle.get().muted : {}
  const snapshots: MediaTabSnapshot[] = []
  for (const tabId of Object.keys(tabs)) {
    const snapshot = makeTabSnapshot(tabId)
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
  let artwork = info.artwork
  if (isPrivateProfileId(record.profileId)) {
    artwork = ''
  }
  return {
    tabId: selected.tabId,
    favicon: record.favicon,
    muted: Boolean(muted[selected.tabId]),
    title,
    artist: info.artist,
    artwork,
    playing: selected.playing,
    hasVideo: info.hasVideo,
    canPlayPause: info.canPlayPause,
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

function sameFrameState(left: TabMediaState | undefined, right: TabMediaState): boolean {
  if (!left) {
    return false
  }
  if (left.frame !== right.frame) {
    return false
  }
  if (!sameMediaInfo(left.info, right.info)) {
    return false
  }
  return (
    left.hasElement === right.hasElement &&
    left.hasMedia === right.hasMedia &&
    left.sound === right.sound &&
    left.duration === right.duration &&
    left.pictureInPicture === right.pictureInPicture
  )
}

function clearTabMedia(tabId: string, webContentsId: number | null): void {
  if (webContentsId !== null) {
    tabByWebContentsId.delete(webContentsId)
  }
  endSession(tabId)
  mediaByTab.delete(tabId)
  audibleByTab.delete(tabId)
}

function parseDuration(value: unknown): number | null {
  if (typeof value !== 'number') {
    return null
  }
  if (!Number.isFinite(value) || value <= 0) {
    return null
  }
  return value
}

export function registerMedia(ctx: FeatureContext): void {
  ctxRef = ctx
  lastActiveByWindow = new Map()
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
      canPlayPause: Boolean(raw.canPlayPause),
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
    const nextState: TabMediaState = {
      info,
      frame,
      updatedAt: Date.now(),
      hasElement: Boolean(raw.hasElement),
      hasMedia: Boolean(raw.hasMedia),
      sound: Boolean(raw.sound),
      duration: parseDuration(raw.duration),
      pictureInPicture: Boolean(raw.pictureInPicture)
    }
    frames.set(key, nextState)
    withOwnerTab(event.sender.id, () => syncTabSession(tabId))
    if (!sameFrameState(previous, nextState)) {
      ctx.ui.notify()
    }
  })

  ctx.events.on('tab.view-created', (payload) => {
    const data = payload as { tabId: string; webContentsId: number }
    tabByWebContentsId.set(data.webContentsId, data.tabId)
    endSession(data.tabId)
    mediaByTab.delete(data.tabId)
    audibleByTab.set(data.tabId, false)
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
  ctx.events.on('tab.crashed', (payload) => {
    const data = payload as { tabId: string }
    clearTabMedia(data.tabId, null)
  })
  ctx.events.on('tab.navigated', (payload) => {
    const data = payload as { tabId: string; isInPage?: boolean }
    if (data.isInPage) {
      return
    }
    endSession(data.tabId)
    mediaByTab.delete(data.tabId)
    audibleByTab.set(data.tabId, false)
    ctx.ui.notify()
  })
  ctx.events.on('tab.audible-changed', (payload) => {
    const data = payload as { tabId: string; audible: boolean }
    audibleByTab.set(data.tabId, data.audible)
    syncTabSession(data.tabId)
    ctx.ui.notify()
  })
  ctx.events.on('tab.activated', (payload) => {
    const data = payload as { tabId: string | null; windowId?: number }
    const windowId = data.windowId ?? 0
    const lastActiveTabId = lastActiveByWindow.get(windowId) ?? null
    const nextActive = data.tabId
    if (lastActiveTabId && lastActiveTabId !== nextActive) {
      const leaving = sessions.get(lastActiveTabId)
      if (leaving) {
        scheduleVisibleAfter(lastActiveTabId, leaving)
      }
    }
    if (nextActive) {
      const entering = sessions.get(nextActive)
      if (entering) {
        if (entering.visibleTimer !== null) {
          clearTimeout(entering.visibleTimer)
          entering.visibleTimer = null
        }
        entering.visibleAfter = 0
      }
    }
    lastActiveByWindow.set(windowId, nextActive)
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
      const state = sessions.get(args.tabId)
      if (state && state.opened) {
        state.dismissed = true
        if (state.missingTimer !== null) {
          clearTimeout(state.missingTimer)
          state.missingTimer = null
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
