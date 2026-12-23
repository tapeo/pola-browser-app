import { ipcRenderer, webFrame } from 'electron'
import isProbablyReaderable from '@mozilla/readability/Readability-readerable.js'
import {
  READER_CHECK_CHANNEL,
  READER_CLOSE_CHANNEL,
  READER_OPEN_CHANNEL,
  READER_PREFS_CHANNEL,
  READER_SOURCE_CHANNEL,
  READER_STATE_CHANNEL
} from '../shared/channels'
import type { ReaderOpenRequest, ReaderPrefs, ReaderViewApi } from '../shared/types'

const ISOLATED_WORLD_ID = 999
const RECHECK_DELAYS_MS = [0, 500, 2000]

let open = false
let openedUrl = ''
let requests = 0
let loading: Promise<ReaderViewApi | null> | null = null

function isWebPage(): boolean {
  return location.protocol === 'http:' || location.protocol === 'https:'
}

function pageUrl(): string {
  return location.href.split('#')[0]
}

function looksLikeArticle(): boolean {
  return location.pathname !== '/' && isProbablyReaderable(document)
}

function report(): void {
  ipcRenderer.send(READER_STATE_CHANNEL, { available: looksLikeArticle(), open })
}

async function fetchView(): Promise<ReaderViewApi | null> {
  const code: unknown = await ipcRenderer.invoke(READER_SOURCE_CHANNEL)
  if (typeof code !== 'string') {
    return null
  }
  await webFrame.executeJavaScriptInIsolatedWorld(ISOLATED_WORLD_ID, [{ code: `(() => {\n${code}\n})();true` }])
  return window.polaReader ?? null
}

function loadView(): Promise<ReaderViewApi | null> {
  if (!loading) {
    loading = fetchView()
      .catch(() => null)
      .then((view) => {
        if (!view) {
          loading = null
        }
        return view
      })
  }
  return loading
}

async function openReader(request: ReaderOpenRequest): Promise<void> {
  const requested = ++requests
  const view = await loadView()
  if (!view || requested !== requests) {
    return
  }
  open = view.open({
    ...request,
    onPrefs: (prefs: ReaderPrefs) => ipcRenderer.send(READER_PREFS_CHANNEL, prefs),
    onClose: () => {
      open = false
      report()
    }
  })
  openedUrl = pageUrl()
  report()
}

function closeReader(): void {
  requests += 1
  window.polaReader?.close()
}

function recheck(): void {
  if (open && pageUrl() !== openedUrl) {
    closeReader()
  }
  for (const delay of RECHECK_DELAYS_MS) {
    window.setTimeout(report, delay)
  }
}

if (process.isMainFrame && isWebPage()) {
  ipcRenderer.on(READER_OPEN_CHANNEL, (_event, request: ReaderOpenRequest) => void openReader(request))
  ipcRenderer.on(READER_CLOSE_CHANNEL, closeReader)
  ipcRenderer.on(READER_CHECK_CHANNEL, recheck)
  window.addEventListener('DOMContentLoaded', report)
  window.addEventListener('load', report)
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      report()
    }
  })
  window.addEventListener('pagehide', closeReader)
}
