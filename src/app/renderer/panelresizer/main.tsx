import '@/shared/renderer/ui/tokens.css'
import '@/shared/renderer/ui/ui.css'
import './panelresizer.css'
import type { ViewState } from '@/shared/common/types'
import { applyPlatformAttribute } from '@/shared/renderer/platform'
import { setRendererLocale } from '@/shared/renderer/i18n'
import { sidebarInset } from '@/shared/common/sidebar'
import { applyThemeView, createThemeApplyState, type ThemeApplyState } from '@/shared/renderer/theme'

interface DragSession {
  pointerId: number
  startScreenX: number
  startWidth: number
  pendingWidth: number
  frame: number
  cleanup: () => void
}

function invoke(command: string, args?: unknown): void {
  void window.pola.invoke(command, args).then((result) => {
    if (!result.ok) {
      console.error(`[pola] command ${command} failed: ${result.error}`)
    }
  })
}

applyPlatformAttribute()

const root = document.createElement('div')
root.className = 'panel-resizer'
const line = document.createElement('div')
line.className = 'panel-resizer-line'
root.appendChild(line)
const container = document.getElementById('root') ?? document.body
container.appendChild(root)

const themeState: ThemeApplyState = createThemeApplyState()
let currentView: ViewState | null = null
let dragging = false
let session: DragSession | null = null

function renderLine(view: ViewState): void {
  if (!dragging) {
    line.style.removeProperty('left')
    return
  }
  let lineLeft = window.innerWidth - view.panel.width - 1
  if (view.themes && view.themes.layout.sidebarPosition === 'right') {
    lineLeft = window.innerWidth - sidebarInset(view.settings.sidebarWidth, view.sidebarShown) - view.panel.width - 1
  }
  line.style.left = `${lineLeft}px`
}

function render(view: ViewState): void {
  setRendererLocale(view.locale)
  currentView = view
  applyThemeView(view, themeState)
  if (dragging) {
    root.classList.add('dragging')
  } else {
    root.classList.remove('dragging')
  }
  renderLine(view)
}

window.pola.onView(render)

function finishDrag(): void {
  const active = session
  if (!active) {
    return
  }
  session = null
  active.cleanup()
  if (root.hasPointerCapture(active.pointerId)) {
    root.releasePointerCapture(active.pointerId)
  }
  if (active.frame !== 0) {
    cancelAnimationFrame(active.frame)
    active.frame = 0
    invoke('sidePanel.setWidth', { width: active.pendingWidth })
  }
  dragging = false
  if (currentView) {
    render(currentView)
  } else {
    root.classList.remove('dragging')
  }
  invoke('sidePanel.resizeEnd', {})
}

root.addEventListener('pointerdown', (event) => {
  if (event.button !== 0 || session || !currentView) {
    return
  }
  event.preventDefault()
  root.setPointerCapture(event.pointerId)
  const active: DragSession = {
    pointerId: event.pointerId,
    startScreenX: event.screenX,
    startWidth: currentView.panel.width,
    pendingWidth: currentView.panel.width,
    frame: 0,
    cleanup: () => undefined
  }
  const onPointerMove = (moveEvent: PointerEvent) => {
    active.pendingWidth = active.startWidth + (active.startScreenX - moveEvent.screenX)
    if (active.frame !== 0) {
      return
    }
    active.frame = requestAnimationFrame(() => {
      active.frame = 0
      invoke('sidePanel.setWidth', { width: active.pendingWidth })
    })
  }
  const onPointerEnd = () => {
    finishDrag()
  }
  const onKeyDown = (keyEvent: KeyboardEvent) => {
    if (keyEvent.key === 'Escape') {
      finishDrag()
    }
  }
  const onVisibilityChange = () => {
    if (document.visibilityState === 'hidden') {
      finishDrag()
    }
  }
  active.cleanup = () => {
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', onPointerEnd)
    window.removeEventListener('pointercancel', onPointerEnd)
    window.removeEventListener('blur', onPointerEnd)
    window.removeEventListener('keydown', onKeyDown)
    document.removeEventListener('visibilitychange', onVisibilityChange)
  }
  session = active
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerEnd)
  window.addEventListener('pointercancel', onPointerEnd)
  window.addEventListener('blur', onPointerEnd)
  window.addEventListener('keydown', onKeyDown)
  document.addEventListener('visibilitychange', onVisibilityChange)
  dragging = true
  root.classList.add('dragging')
  renderLine(currentView)
  invoke('sidePanel.resizeStart', {})
})

window.addEventListener('pagehide', () => {
  const active = session
  if (!active) {
    return
  }
  session = null
  active.cleanup()
})
