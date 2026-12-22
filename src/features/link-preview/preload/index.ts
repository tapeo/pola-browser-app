import { ipcRenderer } from 'electron'
import { LINK_CLICK_CHANNEL, LINK_ESCAPE_CHANNEL } from '../shared/channels'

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

function linkUrlFromEvent(event: MouseEvent): string | null {
  if (event.button !== 0) {
    return null
  }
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
  return href
}

function targetOpensNewTab(event: MouseEvent): boolean {
  for (const item of event.composedPath()) {
    if (item instanceof HTMLAnchorElement) {
      return Boolean(item.target && item.target.toLowerCase() === '_blank')
    }
  }
  return false
}

function handleClick(event: MouseEvent): void {
  if (event.button !== 0 || event.defaultPrevented) {
    return
  }
  if (event.metaKey || event.ctrlKey || event.altKey) {
    return
  }
  const url = linkUrlFromEvent(event)
  if (!url) {
    return
  }
  const handled = ipcRenderer.sendSync(LINK_CLICK_CHANNEL, {
    url,
    shift: event.shiftKey,
    newTab: targetOpensNewTab(event)
  }) as boolean
  if (handled) {
    event.preventDefault()
  }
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

if (isTopFrame()) {
  window.addEventListener('click', handleClick, false)
  window.addEventListener('keydown', handleKeyDown, false)
}
