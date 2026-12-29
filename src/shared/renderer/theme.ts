import type { ViewState } from '@/shared/common/types'
import { setThemeIcons } from '@/shared/renderer/ui/Icon'

const STYLE_ELEMENT_ID = 'pola-theme-css'

function applyThemeCss(css: string, doc: Document): void {
  let element = doc.getElementById(STYLE_ELEMENT_ID)
  if (!css) {
    if (element) {
      element.remove()
    }
    return
  }
  if (!element) {
    const created = doc.createElement('style')
    created.id = STYLE_ELEMENT_ID
    doc.head.appendChild(created)
    element = created
  }
  if (element.textContent !== css) {
    element.textContent = css
  }
}

export interface ThemeApplyState {
  css: string | null
  vars: Map<string, string>
  theme: string
  themeId: string | null
  sidebarSide: string | null
  density: string | null
  backdrop: string | null
  contentFrame: string | null
}

export function createThemeApplyState(): ThemeApplyState {
  return {
    css: null,
    vars: new Map(),
    theme: '',
    themeId: null,
    sidebarSide: null,
    density: null,
    backdrop: null,
    contentFrame: null
  }
}

export function applyThemeView(view: ViewState, prev: ThemeApplyState, doc: Document = document): void {
  if (!view.appearance) {
    return
  }
  const root = doc.documentElement
  const appearance = view.appearance
  const themes = view.themes
  const mode = appearance.dark ? 'dark' : 'light'
  if (prev.theme !== mode) {
    root.dataset.theme = mode
    prev.theme = mode
  }
  const merged: Record<string, string> = {}
  Object.assign(merged, appearance.colors)
  let css = ''
  let themeId: string | null = null
  let sidebarSide: string | null = null
  let density: string | null = null
  if (themes) {
    Object.assign(merged, themes.vars)
    themeId = themes.resolvedId
    sidebarSide = themes.layout.sidebarPosition
    density = themes.layout.density
    if (doc === document) {
      setThemeIcons(themes.icons)
    }
    css = themes.css
  } else if (doc === document) {
    setThemeIcons({})
  }
  if (prev.themeId !== themeId) {
    if (themeId === null) {
      delete root.dataset.themeId
    } else {
      root.dataset.themeId = themeId
    }
    prev.themeId = themeId
  }
  if (prev.sidebarSide !== sidebarSide) {
    if (sidebarSide === null) {
      delete root.dataset.sidebarSide
    } else {
      root.dataset.sidebarSide = sidebarSide
    }
    prev.sidebarSide = sidebarSide
  }
  if (prev.density !== density) {
    if (density === null) {
      delete root.dataset.density
    } else {
      root.dataset.density = density
    }
    prev.density = density
  }
  let contentFrame: string | null = 'flush'
  if (view.settings.framedContent === true) {
    contentFrame = 'framed'
  }
  if (prev.contentFrame !== contentFrame) {
    root.dataset.contentFrame = contentFrame
    prev.contentFrame = contentFrame
  }
  let backdrop: string | null = null
  if (view.nativeBackdrop === false) {
    backdrop = 'opaque'
  } else if (view.nativeBackdrop === true) {
    backdrop = 'native'
  }
  if (prev.backdrop !== backdrop) {
    if (backdrop === null) {
      delete root.dataset.backdrop
    } else {
      root.dataset.backdrop = backdrop
    }
    prev.backdrop = backdrop
  }
  for (const key of [...prev.vars.keys()]) {
    if (merged[key] === undefined) {
      root.style.removeProperty(`--${key}`)
      prev.vars.delete(key)
    }
  }
  for (const [key, value] of Object.entries(merged)) {
    if (prev.vars.get(key) !== value) {
      root.style.setProperty(`--${key}`, value)
      prev.vars.set(key, value)
    }
  }
  if (prev.css !== css) {
    applyThemeCss(css, doc)
    prev.css = css
  }
}
