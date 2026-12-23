import type { ReaderFont, ReaderLabels, ReaderPrefs, ReaderTheme } from '../shared/types'
import { element } from './dom'
import { SIZES_PX } from './styles'

export interface Controls {
  bar: HTMLElement
  menu: HTMLElement
  toggle: HTMLButtonElement
  hideMenu: () => void
}

interface ControlsOptions {
  labels: ReaderLabels
  prefs: ReaderPrefs
  apply: (prefs: ReaderPrefs) => void
  close: () => void
}

function button(label: string, onClick: () => void, attributes: Record<string, string> = {}): HTMLButtonElement {
  const node = element('button', { type: 'button', class: 'button', ...attributes }, [label])
  node.addEventListener('click', onClick)
  return node
}

function row(label: string, buttons: HTMLButtonElement[]): HTMLElement {
  return element('div', { class: 'row', role: 'group', 'aria-label': label }, buttons)
}

export function buildControls({ labels, prefs, apply, close }: ControlsOptions): Controls {
  let current = prefs
  const fonts: [ReaderFont, string][] = [
    ['serif', labels.serif],
    ['sans', labels.sansSerif]
  ]
  const themes: [ReaderTheme, string][] = [
    ['auto', labels.auto],
    ['light', labels.light],
    ['sepia', labels.sepia],
    ['dark', labels.dark]
  ]
  const smaller = button('A−', () => update({ size: current.size - 1 }), { 'aria-label': labels.smallerText })
  const larger = button('A+', () => update({ size: current.size + 1 }), { 'aria-label': labels.largerText })
  const fontButtons = fonts.map(([font, label]) => button(label, () => update({ font }), { 'data-font': font }))
  const themeButtons = themes.map(([theme, label]) => button(label, () => update({ theme }), { 'data-theme': theme }))

  const refresh = (): void => {
    smaller.disabled = current.size <= 0
    larger.disabled = current.size >= SIZES_PX.length - 1
    for (const node of fontButtons) {
      node.setAttribute('aria-pressed', String(node.dataset.font === current.font))
    }
    for (const node of themeButtons) {
      node.setAttribute('aria-pressed', String(node.dataset.theme === current.theme))
    }
  }
  const update = (patch: Partial<ReaderPrefs>): void => {
    current = { ...current, ...patch }
    refresh()
    apply(current)
  }

  const menu = element('div', { class: 'menu' }, [
    row(labels.textSettings, [smaller, larger]),
    row(labels.font, fontButtons),
    row(labels.theme, themeButtons)
  ])
  menu.hidden = true

  const toggle = button(
    'Aa',
    () => {
      menu.hidden = !menu.hidden
      toggle.setAttribute('aria-expanded', String(!menu.hidden))
    },
    { 'aria-label': labels.textSettings, 'aria-expanded': 'false' }
  )
  const hideMenu = (): void => {
    menu.hidden = true
    toggle.setAttribute('aria-expanded', 'false')
  }

  refresh()
  const bar = element('header', { class: 'bar' }, [button(labels.close, close, { 'data-action': 'close' }), toggle, menu])
  return { bar, menu, toggle, hideMenu }
}
