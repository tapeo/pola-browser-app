interface PendingRect {
  local: LocalRect
  resolve(value: LocalRect | null): void
  timer: number
}

export interface LocalRect {
  x: number
  y: number
  width: number
  height: number
}

const FRAME_MESSAGE_TAG = '__polaPasswords'
const pendingRects = new Map<number, PendingRect>()
let rectSequence = 0

export function installFrameListener(): void {
  window.addEventListener('message', handleFrameMessage, true)
}

export function isTopFrame(): boolean {
  try {
    return window.top === window
  } catch {
    return false
  }
}

export function isElementVisible(element: Element): boolean {
  if (!(element instanceof HTMLElement)) {
    return false
  }
  const rect = element.getBoundingClientRect()
  if (rect.width <= 0 || rect.height <= 0) {
    return false
  }
  const style = getComputedStyle(element)
  if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') {
    return false
  }
  if (style.opacity === '0') {
    return false
  }
  return true
}

function localRectOf(element: Element): LocalRect | null {
  if (!isElementVisible(element)) {
    return null
  }
  const rect = element.getBoundingClientRect()
  return {
    x: rect.left,
    y: rect.top,
    width: rect.width,
    height: rect.height
  }
}

export function rectInTopFrame(element: Element): Promise<LocalRect | null> {
  const local = localRectOf(element)
  if (!local) {
    return Promise.resolve(null)
  }
  if (isTopFrame()) {
    return Promise.resolve(local)
  }
  return new Promise((resolve) => {
    const requestId = ++rectSequence
    const timer = window.setTimeout(() => {
      const pending = pendingRects.get(requestId)
      if (!pending) {
        return
      }
      pendingRects.delete(requestId)
      pending.resolve(null)
    }, 600)
    pendingRects.set(requestId, { local, resolve, timer })
    try {
      window.parent.postMessage({ [FRAME_MESSAGE_TAG]: 'rect-request', requestId }, '*')
    } catch {
      window.clearTimeout(timer)
      pendingRects.delete(requestId)
      resolve(null)
    }
  })
}

function handleFrameMessage(event: MessageEvent): void {
  const data = event.data
  if (!data || typeof data !== 'object') {
    return
  }
  const record = data as Record<string, unknown>
  const tag = record[FRAME_MESSAGE_TAG]
  if (tag === 'rect-request') {
    const requestId = record.requestId
    if (typeof requestId !== 'number') {
      return
    }
    const source = event.source
    if (!source) {
      return
    }
    let iframe: HTMLIFrameElement | null = null
    for (const frame of Array.from(document.querySelectorAll('iframe'))) {
      try {
        if (frame.contentWindow === source) {
          iframe = frame
          break
        }
      } catch {}
    }
    if (!iframe) {
      return
    }
    void rectInTopFrame(iframe).then((rect) => {
      if (!rect) {
        return
      }
      try {
        const target = source as Window
        target.postMessage({ [FRAME_MESSAGE_TAG]: 'rect-response', requestId, rect }, '*')
      } catch {}
    })
    return
  }
  if (tag === 'rect-response') {
    const requestId = record.requestId
    const rect = record.rect
    if (typeof requestId !== 'number' || !rect || typeof rect !== 'object') {
      return
    }
    const pending = pendingRects.get(requestId)
    if (!pending) {
      return
    }
    const offset = rect as Record<string, unknown>
    if (typeof offset.x !== 'number' || typeof offset.y !== 'number') {
      return
    }
    pendingRects.delete(requestId)
    window.clearTimeout(pending.timer)
    pending.resolve({
      x: pending.local.x + offset.x,
      y: pending.local.y + offset.y,
      width: pending.local.width,
      height: pending.local.height
    })
  }
}
