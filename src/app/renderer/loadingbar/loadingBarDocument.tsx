import type { ViewState } from '@/shared/common/types'
import { applyThemeView } from '@/shared/renderer/theme'
import type { ThemeApplyState } from '@/shared/renderer/theme'
import tokensCss from '@/shared/renderer/ui/tokens.generated.css?raw'
import {
  LOADING_BAR_DELAY_MS,
  LOADING_BAR_GROW_AT_MS,
  LOADING_BAR_GROW_MS,
  LOADING_BAR_PULSE_MS,
  LOADING_BAR_SEGMENT_MS,
  LOADING_BAR_TRACK_START_MS
} from '@/features/tabs/shared/loadingBar'

const STYLE_ID = 'pola-loading-bar-style'
const TOKENS_STYLE_ID = 'pola-loading-bar-tokens'
const FORCE_STYLE_ID = 'pola-loading-bar-force'

const BASE_CSS = `
html, body {
  margin: 0;
  padding: 0;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: transparent !important;
}
#pola-loading-bar-root {
  position: absolute;
  inset: 0;
  box-sizing: border-box;
  display: flex;
  justify-content: center;
  align-items: flex-start;
  padding-top: 2px;
  background: transparent !important;
  pointer-events: none;
  overflow: hidden;
}
.pola-bar {
  position: relative;
  width: 132px;
  height: 6px;
  flex: 0 0 132px;
  --pola-scale: 0.3492;
  --pola-left: 41px;
  --pola-right: -41px;
  --pola-fill-opacity: 0.92;
  --pola-border-opacity: 0.55;
  opacity: 1;
}
.pola-bar[data-phase='hidden'] {
  display: none;
}
.pola-bar[data-private='true'] {
  --loading-bar: var(--private);
}
.pola-fill,
.pola-border {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.pola-fill {
  opacity: var(--pola-fill-opacity);
}
.pola-border {
  opacity: var(--pola-border-opacity);
}
.pola-fill .f-body {
  position: absolute;
  left: 3px;
  right: 3px;
  top: 1px;
  bottom: 1px;
  background: var(--loading-bar);
  transform: scaleX(var(--pola-scale));
  transform-origin: center;
}
.pola-fill .f-cap {
  position: absolute;
  top: 1px;
  width: 2px;
  height: 4px;
  background: var(--loading-bar);
}
.pola-fill .f-cap.left {
  left: 1px;
  border-radius: 2px 0 0 2px;
  transform: translateX(var(--pola-left));
}
.pola-fill .f-cap.right {
  right: 1px;
  border-radius: 0 2px 2px 0;
  transform: translateX(var(--pola-right));
}
.pola-border .b-body {
  position: absolute;
  left: 3px;
  right: 3px;
  top: 0;
  bottom: 0;
  box-sizing: border-box;
  border-top: 1px solid var(--window-bg);
  border-bottom: 1px solid var(--window-bg);
  transform: scaleX(var(--pola-scale));
  transform-origin: center;
}
.pola-border .b-cap {
  position: absolute;
  top: 0;
  width: 3px;
  height: 6px;
  background: var(--window-bg);
}
.pola-border .b-cap.left {
  left: 0;
  border-radius: 3px 0 0 3px;
  transform: translateX(var(--pola-left));
}
.pola-border .b-cap.right {
  right: 0;
  border-radius: 0 3px 3px 0;
  transform: translateX(var(--pola-right));
}
.pola-segment {
  position: absolute;
  left: 3px;
  top: 1px;
  width: 32px;
  height: 4px;
  border-radius: 2px;
  background: var(--loading-bar);
  opacity: 0;
  transform: translateX(0);
}
.pola-bar[data-phase='pulse'] .pola-fill {
  animation: pola-pulse-fill ${LOADING_BAR_PULSE_MS}ms ease-in-out infinite;
  animation-delay: var(--pola-pulse-delay, 0ms);
}
.pola-bar[data-phase='pulse'] .pola-border {
  animation: pola-pulse-border ${LOADING_BAR_PULSE_MS}ms ease-in-out infinite;
  animation-delay: var(--pola-pulse-delay, 0ms);
}
.pola-bar[data-phase='grow'] .pola-fill {
  animation: pola-grow-fill ${LOADING_BAR_GROW_MS}ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
  animation-delay: var(--pola-grow-delay, 0ms);
}
.pola-bar[data-phase='grow'] .pola-border {
  animation: pola-grow-border ${LOADING_BAR_GROW_MS}ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
  animation-delay: var(--pola-grow-delay, 0ms);
}
.pola-bar[data-phase='grow'] .f-body,
.pola-bar[data-phase='grow'] .b-body {
  animation: pola-grow-body ${LOADING_BAR_GROW_MS}ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
  animation-delay: var(--pola-grow-delay, 0ms);
}
.pola-bar[data-phase='grow'] .f-cap.left,
.pola-bar[data-phase='grow'] .b-cap.left {
  animation: pola-grow-left ${LOADING_BAR_GROW_MS}ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
  animation-delay: var(--pola-grow-delay, 0ms);
}
.pola-bar[data-phase='grow'] .f-cap.right,
.pola-bar[data-phase='grow'] .b-cap.right {
  animation: pola-grow-right ${LOADING_BAR_GROW_MS}ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
  animation-delay: var(--pola-grow-delay, 0ms);
}
.pola-bar[data-phase='track'] {
  --pola-scale: 1;
  --pola-left: 0px;
  --pola-right: 0px;
  --pola-fill-opacity: 0.22;
  --pola-border-opacity: 0.38;
}
.pola-bar[data-phase='track'] .pola-segment {
  opacity: 1;
  animation: pola-segment ${LOADING_BAR_SEGMENT_MS}ms ease-in-out infinite;
  animation-delay: var(--pola-segment-delay, 0ms);
}
.pola-bar[data-phase='finish'] {
  --pola-fill-opacity: 0.96;
  --pola-border-opacity: 0.38;
  animation: pola-finish-bar 300ms ease-in-out both;
  animation-delay: var(--pola-finish-delay, 0ms);
}
.pola-bar[data-phase='finish'] .pola-fill {
  animation: pola-finish-fill 300ms ease-in-out both;
  animation-delay: var(--pola-finish-delay, 0ms);
}
.pola-bar[data-phase='finish'] .pola-border {
  animation: pola-finish-border 300ms ease-in-out both;
  animation-delay: var(--pola-finish-delay, 0ms);
}
@keyframes pola-pulse-fill {
  0%, 100% { opacity: 0; }
  50% { opacity: 0.92; }
}
@keyframes pola-pulse-border {
  0%, 100% { opacity: 0; }
  50% { opacity: 0.55; }
}
@keyframes pola-grow-fill {
  0% { opacity: 0.4; }
  100% { opacity: 0.22; }
}
@keyframes pola-grow-border {
  0% { opacity: 0.24; }
  100% { opacity: 0.38; }
}
@keyframes pola-grow-body {
  from { transform: scaleX(0.3492); }
  to { transform: scaleX(1); }
}
@keyframes pola-grow-left {
  from { transform: translateX(41px); }
  to { transform: translateX(0); }
}
@keyframes pola-grow-right {
  from { transform: translateX(-41px); }
  to { transform: translateX(0); }
}
@keyframes pola-segment {
  0% { transform: translateX(0); }
  50% { transform: translateX(94px); }
  100% { transform: translateX(0); }
}
@keyframes pola-finish-bar {
  0% { transform: scaleX(1); opacity: 1; }
  25% { transform: scaleX(1); opacity: 1; }
  100% { transform: scaleX(0.3); opacity: 0; }
}
@keyframes pola-finish-fill {
  0% { opacity: 0.55; }
  35% { opacity: 0.96; }
  100% { opacity: 0; }
}
@keyframes pola-finish-border {
  0% { opacity: 0.38; }
  35% { opacity: 0.55; }
  100% { opacity: 0; }
}
@media (prefers-reduced-motion: reduce) {
  .pola-bar[data-phase='pulse'] .pola-fill {
    animation: none;
    opacity: 0.92;
  }
  .pola-bar[data-phase='pulse'] .pola-border {
    animation: none;
    opacity: 0.55;
  }
  .pola-bar[data-phase='grow'] .pola-fill,
  .pola-bar[data-phase='grow'] .pola-border,
  .pola-bar[data-phase='grow'] .f-body,
  .pola-bar[data-phase='grow'] .b-body,
  .pola-bar[data-phase='grow'] .f-cap,
  .pola-bar[data-phase='grow'] .b-cap,
  .pola-bar[data-phase='finish'],
  .pola-bar[data-phase='finish'] .pola-fill,
  .pola-bar[data-phase='finish'] .pola-border {
    animation: none;
  }
  .pola-bar[data-phase='grow'],
  .pola-bar[data-phase='track'] {
    --pola-scale: 1;
    --pola-left: 0px;
    --pola-right: 0px;
    --pola-fill-opacity: 0.22;
    --pola-border-opacity: 0.38;
  }
  .pola-bar[data-phase='grow'] .pola-segment,
  .pola-bar[data-phase='track'] .pola-segment {
    opacity: 1;
    animation: none;
    transform: translateX(47px);
  }
  .pola-bar[data-phase='finish'] {
    opacity: 0;
  }
}
`

const BAR_HTML = `
<div id="pola-loading-bar-root" data-region="content">
  <div class="pola-bar" data-part="loading-bar" data-phase="hidden">
    <div class="pola-border">
      <span class="b-cap left"></span>
      <span class="b-body"></span>
      <span class="b-cap right"></span>
    </div>
    <div class="pola-fill">
      <span class="f-cap left"></span>
      <span class="f-body"></span>
      <span class="f-cap right"></span>
    </div>
    <span class="pola-segment"></span>
  </div>
</div>
`

interface BarElements {
  root: HTMLElement
  bar: HTMLElement
}

function barElements(doc: Document): BarElements | null {
  const root = doc.getElementById('pola-loading-bar-root')
  const bar = root?.querySelector<HTMLElement>('.pola-bar') ?? null
  if (!root || !bar) {
    return null
  }
  return { root, bar }
}

function ensureStyle(doc: Document, id: string, css: string): void {
  let element = doc.getElementById(id)
  if (!element) {
    element = doc.createElement('style')
    element.id = id
    doc.head.appendChild(element)
  }
  if (element.textContent !== css) {
    element.textContent = css
  }
}

export function ensureLoadingBarDocument(doc: Document): HTMLElement | null {
  doc.documentElement.dataset.window = 'loading-bar'
  ensureStyle(doc, TOKENS_STYLE_ID, tokensCss)
  let base = doc.getElementById(STYLE_ID)
  if (!base) {
    base = doc.createElement('style')
    base.id = STYLE_ID
    base.textContent = BASE_CSS
    doc.head.appendChild(base)
  }
  if (!doc.getElementById('pola-loading-bar-root')) {
    doc.body.innerHTML = BAR_HTML
  }
  let force = doc.getElementById(FORCE_STYLE_ID)
  if (!force) {
    force = doc.createElement('style')
    force.id = FORCE_STYLE_ID
    force.textContent = `
html, body, #pola-loading-bar-root, [data-region='content'] {
  background: transparent !important;
  background-image: none !important;
}
`
    doc.head.appendChild(force)
  }
  const elements = barElements(doc)
  if (elements) {
    elements.root.style.setProperty('background', 'transparent', 'important')
    elements.root.style.setProperty('background-image', 'none', 'important')
    doc.body.style.setProperty('background', 'transparent', 'important')
    doc.body.style.setProperty('background-image', 'none', 'important')
    doc.documentElement.style.setProperty('background', 'transparent', 'important')
    doc.documentElement.style.setProperty('background-image', 'none', 'important')
  }
  return elements?.root ?? null
}

export function applyLoadingBarTheme(view: ViewState, state: ThemeApplyState, doc: Document): void {
  ensureLoadingBarDocument(doc)
  applyThemeView(view, state, doc)
  ensureLoadingBarDocument(doc)
}

export function setLoadingBarPhase(doc: Document, phase: string, elapsedMs: number): void {
  const elements = barElements(doc)
  if (!elements) {
    return
  }
  const { bar } = elements
  if (phase === 'pulse') {
    const delay = Math.max(0, elapsedMs - LOADING_BAR_DELAY_MS)
    const period = Math.max(0, delay % LOADING_BAR_PULSE_MS)
    bar.style.setProperty('--pola-pulse-delay', `-${period}ms`)
  } else if (phase === 'grow') {
    const delay = Math.max(0, elapsedMs - LOADING_BAR_GROW_AT_MS)
    bar.style.setProperty('--pola-grow-delay', `-${delay}ms`)
  } else if (phase === 'track') {
    const delay = Math.max(0, elapsedMs - LOADING_BAR_TRACK_START_MS)
    const period = Math.max(0, delay % LOADING_BAR_SEGMENT_MS)
    bar.style.setProperty('--pola-segment-delay', `-${period}ms`)
  } else if (phase === 'finish') {
    bar.style.setProperty('--pola-finish-delay', `-${Math.max(0, elapsedMs)}ms`)
  }
  bar.dataset.phase = phase
}

export function setLoadingBarPrivate(doc: Document, privateTab: boolean): void {
  const elements = barElements(doc)
  if (!elements) {
    return
  }
  elements.bar.dataset.private = privateTab ? 'true' : 'false'
}

export function hideLoadingBarDocument(doc: Document): void {
  const elements = barElements(doc)
  if (elements) {
    elements.bar.dataset.phase = 'hidden'
  }
}
