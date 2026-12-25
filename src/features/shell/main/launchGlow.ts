import { systemPreferences, WebContentsView, type BrowserWindow } from 'electron'

const DURATION_MS = 400
const LOAD_BUDGET_MS = 500
const BAND_OPACITY = 0.42
const ACCENT_SHARE_PERCENT = 55
const PLAY_SCRIPT = `document.getElementById('band').animate(
  [{ transform: 'translateY(100%)' }, { transform: 'translateY(-100%)' }],
  { duration: ${DURATION_MS}, easing: 'cubic-bezier(0.5, 1, 0.89, 1)', fill: 'both' }
).finished.then(() => true)`

export type LaunchGlowPhase = 'idle' | 'loading' | 'playing' | 'played' | 'skipped'

export interface LaunchGlowLook {
  dark: boolean
  accent?: string
}

let phase: LaunchGlowPhase = 'idle'
let active: { view: WebContentsView; window: BrowserWindow } | null = null

export function launchGlowPhase(): LaunchGlowPhase {
  return phase
}

export function launchGlowColor({ dark, accent }: LaunchGlowLook): string {
  if (dark || !accent || !/^[#\w\s(),.%/-]+$/.test(accent)) {
    return 'white'
  }
  return `color-mix(in srgb, ${accent} ${ACCENT_SHARE_PERCENT}%, white)`
}

function glowPage(look: LaunchGlowLook): string {
  const html = `<!doctype html><meta charset="utf-8"><style>
html, body { margin: 0; height: 100%; overflow: hidden; background: transparent; }
#band { height: 100%; opacity: ${BAND_OPACITY}; transform: translateY(100%); background: linear-gradient(transparent, ${launchGlowColor(look)}, transparent); }
</style><div id="band"></div>`
  return `data:text/html;charset=utf-8,${encodeURIComponent(html)}`
}

function finish(result: 'played' | 'skipped'): void {
  if (!active) {
    return
  }
  const { view, window } = active
  active = null
  phase = result
  if (!window.isDestroyed()) {
    window.contentView.removeChildView(view)
  }
  if (!view.webContents.isDestroyed()) {
    view.webContents.close()
  }
}

export function cancelLaunchGlow(): void {
  if (phase === 'idle') {
    phase = 'skipped'
    return
  }
  finish('skipped')
}

export function raiseLaunchGlow(window: BrowserWindow): void {
  if (phase === 'playing' && active?.window === window && !window.isDestroyed()) {
    window.contentView.addChildView(active.view)
  }
}

export function playLaunchGlow(window: BrowserWindow, look: LaunchGlowLook): void {
  if (phase !== 'idle' || window.isDestroyed() || systemPreferences.getAnimationSettings().prefersReducedMotion) {
    return
  }
  const view = new WebContentsView({ webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false } })
  view.setBackgroundColor('#00000000')
  phase = 'loading'
  active = { view, window }
  window.once('closed', () => finish('skipped'))
  const budget = setTimeout(() => finish('skipped'), LOAD_BUDGET_MS)
  view.webContents.once('did-finish-load', () => {
    clearTimeout(budget)
    if (active?.view !== view || window.isDestroyed()) {
      return
    }
    const { width, height } = window.getContentBounds()
    view.setBounds({ x: 0, y: 0, width, height })
    window.contentView.addChildView(view)
    phase = 'playing'
    const stuck = setTimeout(() => finish('played'), DURATION_MS * 3)
    void view.webContents
      .executeJavaScript(PLAY_SCRIPT)
      .catch(() => undefined)
      .finally(() => {
        clearTimeout(stuck)
        finish('played')
      })
  })
  void view.webContents.loadURL(glowPage(look)).catch(() => finish('skipped'))
}
