import type { ReaderPrefs, ReaderViewApi, ReaderViewOptions } from '../shared/types'
import { buildControls, type Controls } from './controls'
import { element, mountOverlay } from './dom'
import { extractArticle, type Article } from './extract'
import { READER_CSS, TOAST_CSS } from './styles'

const CHARS_PER_MINUTE = 1000
const TOAST_MS = 3000

function formatDate(value: string, locale: string): string {
  const date = new Date(value)
  if (!value || Number.isNaN(date.getTime())) {
    return ''
  }
  return new Intl.DateTimeFormat(locale, { dateStyle: 'long' }).format(date)
}

function metaLine(article: Article, options: ReaderViewOptions): string {
  const minutes = Math.max(1, Math.round(article.length / CHARS_PER_MINUTE))
  const readingTime = options.labels.readingTime.replace('{minutes}', String(minutes))
  const date = formatDate(article.publishedTime, options.locale)
  return [article.siteName, article.byline, date, readingTime].filter(Boolean).join(' · ')
}

function articleNode(article: Article, options: ReaderViewOptions): HTMLElement {
  const node = element('article', { class: 'article' }, [
    element('h1', {}, [article.title]),
    element('p', { class: 'meta' }, [metaLine(article, options)]),
    element('div', { class: 'content' }, [article.content])
  ])
  if (article.lang) {
    node.lang = article.lang
  }
  if (article.dir) {
    node.dir = article.dir
  }
  return node
}

function decodedFragment(fragment: string): string {
  try {
    return decodeURIComponent(fragment)
  } catch {
    return fragment
  }
}

function samePageAnchor(event: Event): string | null {
  const anchor = event.composedPath().find((target) => target instanceof HTMLAnchorElement)
  const href = (anchor as HTMLAnchorElement | undefined)?.getAttribute('href')
  if (!href) {
    return null
  }
  const [address, fragment] = new URL(href, location.href).href.split('#')
  if (fragment === undefined || address !== location.href.split('#')[0]) {
    return null
  }
  return decodedFragment(fragment)
}

function applyPrefs(reader: HTMLElement, prefs: ReaderPrefs): void {
  reader.dataset.theme = prefs.theme
  reader.dataset.font = prefs.font
  reader.dataset.size = String(prefs.size)
}

function handleClick(event: Event, reader: HTMLElement, controls: Controls): void {
  const path = event.composedPath()
  if (!path.includes(controls.menu) && !path.includes(controls.toggle)) {
    controls.hideMenu()
  }
  const fragment = samePageAnchor(event)
  if (fragment === null) {
    return
  }
  event.preventDefault()
  const escaped = CSS.escape(fragment)
  reader.querySelector(`[id="${escaped}"], [name="${escaped}"]`)?.scrollIntoView()
}

function lockPageScroll(): () => void {
  const { style } = document.documentElement
  const value = style.getPropertyValue('overflow')
  const priority = style.getPropertyPriority('overflow')
  style.setProperty('overflow', 'hidden', 'important')
  return () => style.setProperty('overflow', value, priority)
}

function mountReader(article: Article, options: ReaderViewOptions, close: () => void): () => void {
  const { scrollX, scrollY } = window
  const focused = document.activeElement

  const controls = buildControls({
    labels: options.labels,
    prefs: options.prefs,
    close,
    apply: (prefs) => {
      applyPrefs(reader, prefs)
      options.onPrefs(prefs)
    }
  })
  const reader = element('dialog', { class: 'reader', closedby: 'none', 'aria-label': options.labels.readingView, tabindex: '-1' }, [
    controls.bar,
    articleNode(article, options)
  ])
  applyPrefs(reader, options.prefs)
  reader.addEventListener('click', (event) => handleClick(event, reader, controls))

  const handleKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape' || event.isComposing) {
      return
    }
    event.preventDefault()
    event.stopImmediatePropagation()
    if (controls.menu.hidden) {
      close()
      return
    }
    controls.hideMenu()
    controls.toggle.focus()
  }

  const show = (): void => {
    reader.showModal()
    reader.focus({ preventScroll: true })
  }
  const stayOnTop = (event: Event): void => {
    const opened = (event as ToggleEvent).newState === 'open'
    if (opened && event.target instanceof Element && event.target.matches(':modal, :popover-open')) {
      reader.close()
      show()
    }
  }

  for (const media of document.querySelectorAll<HTMLMediaElement>('video, audio')) {
    media.pause()
  }
  const host = mountOverlay(READER_CSS, reader)
  const unlockPageScroll = lockPageScroll()
  show()
  window.addEventListener('keydown', handleKey, true)
  window.addEventListener('toggle', stayOnTop, true)

  return () => {
    window.removeEventListener('keydown', handleKey, true)
    window.removeEventListener('toggle', stayOnTop, true)
    host.remove()
    unlockPageScroll()
    window.scrollTo({ left: scrollX, top: scrollY, behavior: 'instant' })
    if (focused instanceof HTMLElement) {
      focused.focus({ preventScroll: true })
    }
  }
}

function showToast(message: string): void {
  const toast = mountOverlay(TOAST_CSS, element('div', { class: 'toast', role: 'status' }, [message]))
  toast.popover = 'manual'
  toast.showPopover()
  window.setTimeout(() => toast.remove(), TOAST_MS)
}

function readArticle(): Article | null {
  try {
    return extractArticle()
  } catch {
    return null
  }
}

export function createReaderView(): ReaderViewApi {
  let dispose: (() => void) | null = null
  let notifyClosed: (() => void) | null = null

  const close = (): void => {
    if (!dispose) {
      return
    }
    dispose()
    dispose = null
    notifyClosed?.()
  }

  return {
    close,
    open: (options) => {
      if (dispose) {
        return true
      }
      const article = readArticle()
      if (!article) {
        showToast(options.labels.notFound)
        return false
      }
      notifyClosed = options.onClose
      dispose = mountReader(article, options, close)
      return true
    }
  }
}
