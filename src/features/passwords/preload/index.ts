import { ipcRenderer } from 'electron'
import {
  PASSWORDS_CONTEXT_CHANNEL,
  PASSWORDS_DISMISS_CHANNEL,
  PASSWORDS_FIELD_CHANNEL,
  PASSWORDS_FILL_CHANNEL,
  PASSWORDS_LOGIN_ATTEMPT_CHANNEL,
  PASSWORDS_MENU_KEY_CHANNEL,
  PASSWORDS_PAGE_INFO_CHANNEL,
  PASSWORDS_PAGE_INFO_REQUEST_CHANNEL,
  PASSWORDS_SESSION_CHANNEL
} from '../shared/channels'
import type { PasswordContextMessage, PasswordFieldKind, PasswordFieldMessage, PasswordFillMessage } from '../shared/types'
import {
  applyFill,
  buildFieldMessage,
  classifyContextKind,
  classifyInput,
  findUsernameFieldFor,
  focusedInput,
  inputTypeOf,
  isEditableTarget,
  pageInfo,
  rememberContextTarget,
  rememberFocusedInput,
  resetWatch,
  sendFieldsInfo,
  visiblePasswordInputs
} from './fields'
import { installFrameListener, rectInTopFrame } from './frame'

let menuOpen = false
let fieldSequence = 0
let lastAttemptKey = ''
let lastAttemptAt = 0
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
  const target = event.target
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
  if (event.isTrusted && event.target instanceof Element) {
    let input: HTMLInputElement | null = null
    if (event.target instanceof HTMLInputElement) {
      input = event.target
    } else if (event.target instanceof HTMLLabelElement && event.target.control instanceof HTMLInputElement) {
      input = event.target.control
    }
    if (input) {
      lastTrustedInput = input
      lastTrustedInputAt = performance.now()
      if (!menuOpen && document.activeElement === input) {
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
  const target = event.target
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
  if (menuOpen) {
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
  const target = event.target
  if (!(target instanceof HTMLInputElement)) {
    return
  }
  if (inputTypeOf(target) !== 'password') {
    return
  }
  if (event.metaKey || event.ctrlKey || event.altKey) {
    return
  }
  window.setTimeout(() => {
    reportLoginAttempt(target.closest('form') ?? document)
  }, 0)
}

function handleClick(event: MouseEvent): void {
  const target = event.target
  if (!(target instanceof Element)) {
    return
  }
  const button = target.closest('button, input')
  if (!button) {
    return
  }
  if (button instanceof HTMLButtonElement) {
    const type = (button.getAttribute('type') ?? 'submit').toLowerCase()
    if (type !== 'submit') {
      return
    }
  } else if (button instanceof HTMLInputElement) {
    const type = inputTypeOf(button)
    if (type !== 'submit' && type !== 'image') {
      return
    }
  } else {
    return
  }
  const form = button.closest('form')
  let scope: ParentNode = document
  if (form) {
    scope = form
  }
  window.setTimeout(() => {
    reportLoginAttempt(scope)
  }, 0)
}

function handleSubmit(event: SubmitEvent): void {
  const target = event.target
  if (target instanceof HTMLFormElement) {
    reportLoginAttempt(target)
    return
  }
  reportLoginAttempt(document)
}

function reportLoginAttempt(scope: ParentNode): void {
  const passwords = visiblePasswordInputs(scope).filter((input) => input.value.length > 0)
  if (passwords.length === 0) {
    return
  }
  const passwordInput = passwords[0]
  const usernameField = findUsernameFieldFor(passwordInput)
  let username = ''
  let hasUsernameField = false
  if (usernameField) {
    username = usernameField.value
    hasUsernameField = true
  }
  const password = passwordInput.value
  const key = `${username}\u0000${password}`
  const now = Date.now()
  if (key === lastAttemptKey && now - lastAttemptAt < 2000) {
    return
  }
  lastAttemptKey = key
  lastAttemptAt = now
  ipcRenderer.send(PASSWORDS_LOGIN_ATTEMPT_CHANNEL, {
    url: location.href,
    username,
    password,
    hasUsernameField
  })
}

function sendContextMessage(element: Element): void {
  const kind = classifyContextKind(element)
  void rectInTopFrame(element).then((rect) => {
    const message: PasswordContextMessage = { kind, rect }
    ipcRenderer.send(PASSWORDS_CONTEXT_CHANNEL, message)
  })
}

function handleContextMenu(event: MouseEvent): void {
  const target = event.target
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
  window.addEventListener('keydown', handleKeyDown, true)
  window.addEventListener('click', handleClick, true)
  window.addEventListener('submit', handleSubmit, true)
  window.addEventListener('contextmenu', handleContextMenu, true)
  window.addEventListener('scroll', handleScroll, true)
  window.addEventListener('resize', handleScroll, true)
  ipcRenderer.on(PASSWORDS_SESSION_CHANNEL, (_event, payload: unknown) => {
    if (!payload || typeof payload !== 'object') {
      menuOpen = false
      return
    }
    const data = payload as { open?: unknown }
    menuOpen = data.open === true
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
      info: pageInfo()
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
