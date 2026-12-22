import { ipcRenderer } from 'electron'
import {
  LINK_ESCAPE_CHANNEL,
  LINK_PREVIEW_OPEN_CHANNEL,
  LINK_PREVIEW_STATE_CHANNEL,
  LINK_PREVIEW_STATE_QUERY
} from '../shared/channels'
import { appLinkHostsMatch } from '../shared/host'

let interceptExternalLinks = false

function isTopFrame(): boolean {
  try {
    return window.top === window
  } catch {
    return false
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  let node: Element | null = null
  if (target instanceof Element) {
    node = target
  } else if (target instanceof Node) {
    node = target.parentElement
  }
  if (!node) {
    return false
  }
  const tag = node.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true
  }
  if (node instanceof HTMLElement && (node.isContentEditable || node.getAttribute('contenteditable') !== null)) {
    return true
  }
  return false
}

function handleKeyDown(event: KeyboardEvent): void {
  if (event.key !== 'Escape' || event.isComposing) {
    return
  }
  if (isEditableTarget(event.target)) {
    return
  }
  window.setTimeout(() => {
    if (event.defaultPrevented) {
      return
    }
    ipcRenderer.send(LINK_ESCAPE_CHANNEL)
  }, 0)
}

function linkOpenTarget(event: MouseEvent): { url: string; target: string } | null {
  let anchor: HTMLAnchorElement | null = null
  for (const item of event.composedPath()) {
    if (item instanceof HTMLAnchorElement && item.href) {
      anchor = item
      break
    }
    if (item instanceof Element) {
      const found = item.closest('a[href]')
      if (found instanceof HTMLAnchorElement && found.href) {
        anchor = found
        break
      }
    }
  }
  if (!anchor || anchor.hasAttribute('download')) {
    return null
  }
  const href = anchor.href
  if (!/^https?:\/\//i.test(href)) {
    return null
  }
  return { url: href, target: (anchor.target || '').toLowerCase() }
}

function handleClick(event: MouseEvent): void {
  if (!interceptExternalLinks || event.defaultPrevented) {
    return
  }
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) {
    return
  }
  const link = linkOpenTarget(event)
  if (!link) {
    return
  }
  if (link.target && link.target !== '_self') {
    return
  }
  let targetHost = ''
  try {
    targetHost = new URL(link.url).hostname.toLowerCase()
  } catch {
    return
  }
  const sourceHost = window.location.hostname.toLowerCase()
  if (appLinkHostsMatch(sourceHost, targetHost)) {
    return
  }
  event.preventDefault()
  ipcRenderer.send(LINK_PREVIEW_OPEN_CHANNEL, { url: link.url })
}

if (isTopFrame()) {
  interceptExternalLinks = ipcRenderer.sendSync(LINK_PREVIEW_STATE_QUERY) === true
  ipcRenderer.on(LINK_PREVIEW_STATE_CHANNEL, (_event, enabled: unknown) => {
    interceptExternalLinks = enabled === true
  })
  window.addEventListener('click', handleClick, false)
  window.addEventListener('keydown', handleKeyDown, false)
}
