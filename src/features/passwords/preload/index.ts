import { ipcRenderer } from 'electron'
import {
  PASSWORDS_CONTEXT_CHANNEL,
  PASSWORDS_DISMISS_CHANNEL,
  PASSWORDS_FIELD_CHANNEL,
  PASSWORDS_FILL_CHANNEL,
  PASSWORDS_MENU_KEY_CHANNEL,
  PASSWORDS_PAGE_INFO_CHANNEL,
  PASSWORDS_PAGE_INFO_REQUEST_CHANNEL,
  PASSWORDS_SESSION_CHANNEL
} from '../shared/channels'
import type { PasswordContextMessage, PasswordFieldKind, PasswordFieldMessage, PasswordFillMessage } from '../shared/types'
import { handleClick, handlePointerUp, reportLoginAttempt, sawRequest } from './attempts'
import { closestForm, deepActiveElement, eventOrigin } from './dom'
import {
  applyFill,
  buildFieldMessage,
  classifyContextKind,
  classifyInput,
  focusedInput,
  isEditableTarget,
  isPasswordInput,
  isUsernameInput,
  pageInfo,
  rememberContextTarget,
  rememberFocusedInput,
  resetWatch,
  sendFieldsInfo
} from './fields'
import { installFrameListener, rectInTopFrame } from './frame'

let menuOpen = false
let menuEnterPasses = false
let fieldSequence = 0
let lastScrollNotice = 0
let lastTrustedInput: HTMLInputElement | null = null
let lastTrustedInputAt = 0
let lastTrustedTabAt = 0

function isTrustedFocus(target: HTMLInputElement): boolean {
  const now = performance.now()
  if (lastTrustedInput === target && now - lastTrustedInputAt < 500) {
    return true
  }
  return now - lastTrustedTabAt < 250
}

function isActivePage(): boolean {
  if (typeof location === 'undefined') {
    return false
  }
  return location.protocol === 'http:' || location.protocol === 'https:'
}
function reportField(input: HTMLInputElement, kind: PasswordFieldKind): void {
  const sequence = ++fieldSequence
  const info = buildFieldMessage(input, kind)
  if (!info) {
    return
  }
  void rectInTopFrame(input).then((rect) => {
    if (sequence !== fieldSequence || !rect) {
      return
    }
    const message: PasswordFieldMessage = { ...info, rect }
    ipcRenderer.send(PASSWORDS_FIELD_CHANNEL, message)
  })
}

function handleFocusIn(event: FocusEvent): void {
  const target = eventOrigin(event)
  if (!(target instanceof HTMLInputElement)) {
    return
  }
  rememberFocusedInput(target)
  const kind = classifyInput(target)
  if (!kind) {
    return
  }
  if (!isTrustedFocus(target)) {
    return
  }
  reportField(target, kind)
}

function handlePointerDown(event: PointerEvent): void {
  const target = eventOrigin(event)
  if (event.isTrusted && target instanceof Element) {
    let input: HTMLInputElement | null = null
    if (target instanceof HTMLInputElement) {
      input = target
    } else if (target instanceof HTMLLabelElement && target.control instanceof HTMLInputElement) {
      input = target.control
    }
    if (input) {
      lastTrustedInput = input
      lastTrustedInputAt = performance.now()
      if (!menuOpen && deepActiveElement() === input) {
        const kind = classifyInput(input)
        if (kind) {
          reportField(input, kind)
        }
      }
    }
  }
  if (!menuOpen) {
    return
  }
  const active = focusedInput()
  if (active && target instanceof Node && target === active) {
    return
  }
  ipcRenderer.send(PASSWORDS_DISMISS_CHANNEL)
}

function handleScroll(): void {
  if (!menuOpen) {
    return
  }
  const now = performance.now()
  if (now - lastScrollNotice < 120) {
    return
  }
  lastScrollNotice = now
  ipcRenderer.send(PASSWORDS_DISMISS_CHANNEL)
}

function handleKeyDown(event: KeyboardEvent): void {
  if (event.isComposing) {
    return
  }
  if (event.isTrusted && event.key === 'Tab') {
    lastTrustedTabAt = performance.now()
  }
  const menuLetsEnterThrough = menuOpen && event.key === 'Enter' && menuEnterPasses
  if (menuOpen && !menuLetsEnterThrough) {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp' && event.key !== 'Enter' && event.key !== 'Escape') {
      return
    }
    if (event.metaKey || event.ctrlKey || event.altKey) {
      return
    }
    event.preventDefault()
    event.stopImmediatePropagation()
    ipcRenderer.send(PASSWORDS_MENU_KEY_CHANNEL, { key: event.key })
    return
  }
  if (event.key !== 'Enter') {
    return
  }
  const target = eventOrigin(event)
  if (!(target instanceof HTMLInputElement)) {
    return
  }
  if (!isPasswordInput(target) && !isUsernameInput(target)) {
    return
  }
  if (event.metaKey || event.ctrlKey || event.altKey) {
    return
  }
  reportLoginAttempt(closestForm(target), false)
}

function handleSubmit(event: SubmitEvent): void {
  const target = eventOrigin(event)
  if (target instanceof HTMLFormElement) {
    reportLoginAttempt(target, false)
    return
  }
  reportLoginAttempt(null, false)
}

function sendContextMessage(element: Element): void {
  const kind = classifyContextKind(element)
  void rectInTopFrame(element).then((rect) => {
    const message: PasswordContextMessage = { kind, rect }
    ipcRenderer.send(PASSWORDS_CONTEXT_CHANNEL, message)
  })
}

function handleContextMenu(event: MouseEvent): void {
  const target = eventOrigin(event)
  let element: Element | null = null
  if (target instanceof Element) {
    element = target
  } else if (target instanceof Node) {
    element = target.parentElement
  }
  if (!element) {
    return
  }
  rememberContextTarget(element)
  if (!isEditableTarget(element)) {
    return
  }
  sendContextMessage(element)
}

function installListeners(): void {
  installFrameListener()
  window.addEventListener('focusin', handleFocusIn, true)
  window.addEventListener('pointerdown', handlePointerDown, true)
  window.addEventListener('pointerup', handlePointerUp, true)
  window.addEventListener('keydown', handleKeyDown, true)
  window.addEventListener('click', handleClick, true)
  window.addEventListener('submit', handleSubmit, true)
  window.addEventListener('contextmenu', handleContextMenu, true)
  window.addEventListener('scroll', handleScroll, true)
  window.addEventListener('resize', handleScroll, true)
  ipcRenderer.on(PASSWORDS_SESSION_CHANNEL, (_event, payload: unknown) => {
    if (!payload || typeof payload !== 'object') {
      menuOpen = false
      menuEnterPasses = false
      return
    }
    const data = payload as { open?: unknown; enterPasses?: unknown }
    menuOpen = data.open === true
    menuEnterPasses = data.enterPasses === true
  })
  ipcRenderer.on(PASSWORDS_FILL_CHANNEL, (_event, payload: unknown) => {
    if (!payload || typeof payload !== 'object') {
      return
    }
    const data = payload as Partial<PasswordFillMessage>
    if (
      data.mode !== 'login' &&
      data.mode !== 'password' &&
      data.mode !== 'new-password' &&
      data.mode !== 'username'
    ) {
      return
    }
    let username: string | undefined = undefined
    if (typeof data.username === 'string') {
      username = data.username
    }
    let password: string | undefined = undefined
    if (typeof data.password === 'string') {
      password = data.password
    }
    applyFill({
      mode: data.mode,
      username,
      password
    })
  })
  ipcRenderer.on(PASSWORDS_PAGE_INFO_REQUEST_CHANNEL, (_event, payload: unknown) => {
    if (!payload || typeof payload !== 'object') {
      return
    }
    const data = payload as { requestId?: unknown }
    if (typeof data.requestId !== 'number') {
      return
    }
    ipcRenderer.send(PASSWORDS_PAGE_INFO_CHANNEL, {
      requestId: data.requestId,
      info: { ...pageInfo(), requested: sawRequest() }
    })
  })
  const onReady = (): void => {
    sendFieldsInfo()
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', onReady, { once: true })
  } else {
    onReady()
  }
  window.addEventListener('pagehide', () => {
    resetWatch()
  })
}

if (isActivePage()) {
  installListeners()
}
