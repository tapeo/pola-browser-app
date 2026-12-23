import type { WebContents } from 'electron'
import { isWebUrl } from '@/shared/common/url'
import { PASSWORDS_FILL_CHANNEL, PASSWORDS_PAGE_INFO_REQUEST_CHANNEL } from '../shared/channels'
import type {
  PasswordFillMessage,
  PasswordLoginAttemptMessage,
  PasswordPageInfo
} from '../shared/types'
import { sameSiteUrls } from '../shared/match'
import { syncOverlay } from './overlay-sync'
import { ensureVault, isActive, notify, runtime, type PendingLogin, type SavePrompt } from './runtime'
import { contextForContents, frameContextFor, sameFrame } from './sites'

const LOGIN_CHECK_DELAY_MS = 2500
const LOGIN_NAVIGATION_DELAY_MS = 350
const PAGE_INFO_TIMEOUT_MS = 1200

export function normalizePathKey(url: string): string {
  try {
    const parsed = new URL(url)
    return `${parsed.origin}${parsed.pathname}`
  } catch {
    return ''
  }
}

export function clearPendingLogin(contentsId: number): void {
  const pending = runtime.pendingLogins.get(contentsId)
  if (!pending) {
    return
  }
  if (pending.timer) {
    clearTimeout(pending.timer)
    pending.timer = null
  }
  if (pending.requestId !== null) {
    const waiter = runtime.pageInfoWaiters.get(pending.requestId)
    if (waiter) {
      clearTimeout(waiter.timer)
      runtime.pageInfoWaiters.delete(pending.requestId)
    }
  }
  runtime.pendingLogins.delete(contentsId)
}

export function scheduleLoginCheck(pending: PendingLogin, delay: number): void {
  if (pending.timer) {
    clearTimeout(pending.timer)
  }
  pending.timer = setTimeout(() => {
    pending.timer = null
    void requestPageInfo(pending)
  }, delay)
}

async function requestPageInfo(pending: PendingLogin): Promise<void> {
  if (runtime.pendingLogins.get(pending.contentsId) !== pending) {
    return
  }
  if (pending.contents.isDestroyed()) {
    clearPendingLogin(pending.contentsId)
    return
  }
  let frame: Electron.WebFrameMain
  try {
    frame = pending.contents.mainFrame
  } catch {
    clearPendingLogin(pending.contentsId)
    return
  }
  if (frame.isDestroyed() || !isWebUrl(frame.url)) {
    finishLoginCheck(pending, null)
    return
  }
  const requestId = ++runtime.pageInfoSeq
  const timer = setTimeout(() => {
    const waiter = runtime.pageInfoWaiters.get(requestId)
    if (!waiter) {
      return
    }
    runtime.pageInfoWaiters.delete(requestId)
    finishLoginCheck(waiter.pending, null)
  }, PAGE_INFO_TIMEOUT_MS)
  runtime.pageInfoWaiters.set(requestId, { pending, timer })
  pending.requestId = requestId
  try {
    frame.send(PASSWORDS_PAGE_INFO_REQUEST_CHANNEL, { requestId })
  } catch {
    clearTimeout(timer)
    runtime.pageInfoWaiters.delete(requestId)
    finishLoginCheck(pending, null)
  }
}

export function handlePageInfoReply(frame: Electron.WebFrameMain | null, payload: unknown): void {
  if (!payload || typeof payload !== 'object') {
    return
  }
  const data = payload as { requestId?: unknown; info?: unknown }
  if (typeof data.requestId !== 'number') {
    return
  }
  const waiter = runtime.pageInfoWaiters.get(data.requestId)
  if (!waiter) {
    return
  }
  let mainFrame: Electron.WebFrameMain | null = null
  try {
    mainFrame = waiter.pending.contents.mainFrame
  } catch {
    mainFrame = null
  }
  if (!sameFrame(frame, mainFrame)) {
    return
  }
  runtime.pageInfoWaiters.delete(data.requestId)
  clearTimeout(waiter.timer)
  if (!data.info || typeof data.info !== 'object') {
    finishLoginCheck(waiter.pending, null)
    return
  }
  const raw = data.info as { url?: unknown; hasPasswordField?: unknown; hasUsernameField?: unknown }
  if (typeof raw.url !== 'string' || typeof raw.hasPasswordField !== 'boolean') {
    finishLoginCheck(waiter.pending, null)
    return
  }
  const info: PasswordPageInfo = {
    url: raw.url,
    hasPasswordField: raw.hasPasswordField,
    hasUsernameField: raw.hasUsernameField === true
  }
  finishLoginCheck(waiter.pending, info)
}

function finishLoginCheck(pending: PendingLogin, info: PasswordPageInfo | null): void {
  if (runtime.pendingLogins.get(pending.contentsId) !== pending) {
    return
  }
  pending.requestId = null
  runtime.pendingLogins.delete(pending.contentsId)
  if (!info) {
    return
  }
  if (!isWebUrl(info.url)) {
    return
  }
  const differentPage = normalizePathKey(pending.attemptKey) !== normalizePathKey(info.url)
  if (differentPage || !info.hasPasswordField) {
    void handleLoginSuccess(pending)
  }
}

async function handleLoginSuccess(pending: PendingLogin): Promise<void> {
  if (!isActive() || !runtime.ctx) {
    return
  }
  const page = contextForContents(pending.contents, runtime.ctx)
  if (!page || page.privateBrowsing) {
    return
  }
  const current = await ensureVault()
  if (!current || current.isCorrupted) {
    return
  }
  const existing = current.entries().find(
    (entry) => entry.site === pending.site && entry.username === pending.username
  )
  if (existing && existing.password === pending.password) {
    current.recordUsage(existing.id)
    return
  }
  if (current.isBlocked(pending.site)) {
    return
  }
  let variant: 'save' | 'update' = 'save'
  if (existing) {
    variant = 'update'
  }
  const prompt: SavePrompt = {
    id: ++runtime.promptSeq,
    contents: pending.contents,
    contentsId: pending.contentsId,
    site: pending.site,
    url: pending.url,
    secured: pending.secured,
    username: pending.username,
    password: pending.password,
    profileId: page.profileId,
    variant
  }
  runtime.prompts.set(pending.contentsId, prompt)
  syncOverlay()
  notify()
}

export function handleLoginAttempt(
  contents: WebContents,
  frame: Electron.WebFrameMain | null,
  message: PasswordLoginAttemptMessage
): void {
  const context = runtime.ctx
  if (!context || !isActive()) {
    return
  }
  const frameCtx = frameContextFor(contents, frame, context)
  if (!frameCtx) {
    return
  }
  const page = frameCtx.page
  if (page.privateBrowsing) {
    return
  }
  if (!message.password || !message.url) {
    return
  }
  if (!isWebUrl(message.url)) {
    return
  }
  if (!sameSiteUrls(page.pageUrl, message.url)) {
    return
  }
  clearPendingLogin(contents.id)
  const pending: PendingLogin = {
    id: ++runtime.loginSeq,
    contents,
    contentsId: contents.id,
    attemptKey: normalizePathKey(message.url),
    pageUrl: page.pageUrl,
    site: page.site,
    url: page.origin,
    secured: page.secured,
    username: message.username,
    password: message.password,
    profileId: page.profileId,
    timer: null,
    requestId: null
  }
  runtime.pendingLogins.set(contents.id, pending)
  scheduleLoginCheck(pending, LOGIN_CHECK_DELAY_MS)
}

export function handleFieldsInfo(
  contents: WebContents,
  frame: Electron.WebFrameMain | null,
  info: { hasPasswordField: boolean; hasUsernameField: boolean }
): void {
  const context = runtime.ctx
  if (!context || !isActive() || !info.hasPasswordField) {
    return
  }
  const choice = runtime.pendingChoices.get(contents.id)
  if (!choice) {
    return
  }
  if (choice.expiresAt <= Date.now()) {
    runtime.pendingChoices.delete(contents.id)
    return
  }
  const frameCtx = frameContextFor(contents, frame, context)
  if (!frameCtx) {
    return
  }
  if (!sameSiteUrls(choice.pageUrl, frameCtx.page.pageUrl)) {
    return
  }
  runtime.pendingChoices.delete(contents.id)
  const payload: PasswordFillMessage = {
    mode: 'login',
    username: choice.username,
    password: choice.password
  }
  try {
    if (!frameCtx.frame.isDestroyed()) {
      frameCtx.frame.send(PASSWORDS_FILL_CHANNEL, payload)
    }
  } catch {}
}

export function navigationDelayMs(): number {
  return LOGIN_NAVIGATION_DELAY_MS
}
