import { SIDEBAR_PEEK_DWELL_MS } from '@/shared/common/constants'
import { applyPlatformAttribute } from '@/shared/renderer/platform'
import './sidebaredge.css'

applyPlatformAttribute()

let timer: number | null = null

function clearTimer(): void {
  if (timer !== null) {
    window.clearTimeout(timer)
    timer = null
  }
}

function peek(): void {
  clearTimer()
  const result = window.pola.invoke('shell.peekSidebar', {})
  void result.then((response) => {
    if (!response.ok) {
      console.error(`[pola] command shell.peekSidebar failed: ${response.error}`)
    }
  })
}

function startTimer(): void {
  if (timer !== null) {
    return
  }
  timer = window.setTimeout(() => {
    timer = null
    peek()
  }, SIDEBAR_PEEK_DWELL_MS)
}

const edge = document.createElement('div')
edge.className = 'sidebar-edge'
edge.setAttribute('aria-hidden', 'true')
edge.addEventListener('pointerenter', (event) => {
  if (event.buttons === 0) {
    startTimer()
  }
})
edge.addEventListener('pointermove', (event) => {
  if (event.buttons === 0) {
    startTimer()
  }
})
edge.addEventListener('pointerleave', clearTimer)
edge.addEventListener('pointerdown', peek)
window.addEventListener('pagehide', clearTimer)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    clearTimer()
  }
})

const container = document.getElementById('root') ?? document.body
container.appendChild(edge)
