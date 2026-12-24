import { ipcRenderer } from 'electron'
import {
  PASSWORDS_LOGIN_ATTEMPT_CHANNEL,
  PASSWORDS_LOGIN_CANCEL_CHANNEL,
  PASSWORDS_USERNAME_CHANNEL
} from '../shared/channels'
import { passwordToSave } from '../shared/password-choice'
import { LOGIN_WAIT_LIMIT_MS } from '../shared/types'
import { closestForm } from './dom'
import {
  inputTypeOf,
  isUsernameInput,
  rememberPassword,
  textCandidates,
  usernameForSave,
  visiblePasswordInputs
} from './fields'
import { isTopFrame } from './frame'

const REPEATED_ATTEMPT_MS = 2000
const BUTTON_INPUT_TYPES = ['submit', 'image', 'button']

let lastAttemptKey = ''
let lastAttemptAt = 0
let lastAttemptWeak = false
let requestWatch: PerformanceObserver | null = null
let requestsSince = 0
let requestSeen = false

function noteRequests(entries: PerformanceEntryList): void {
  const made = entries.some((entry) => {
    const initiator = (entry as PerformanceResourceTiming).initiatorType
    return entry.startTime >= requestsSince && (initiator === 'fetch' || initiator === 'xmlhttprequest')
  })
  if (made) {
    requestSeen = true
  }
}

function watchRequests(): void {
  requestWatch?.disconnect()
  requestSeen = false
  requestsSince = performance.now()
  requestWatch = new PerformanceObserver((list) => noteRequests(list.getEntries()))
  requestWatch.observe({ type: 'resource' })
}

export function sawRequest(): boolean {
  if (requestWatch) {
    noteRequests(requestWatch.takeRecords())
  }
  return requestSeen
}

function reportUsernameStep(form: HTMLFormElement | null): void {
  const field = textCandidates(form).find((input) => input.value.trim() !== '' && isUsernameInput(input))
  if (!field) {
    return
  }
  ipcRenderer.send(PASSWORDS_USERNAME_CHANNEL, { url: location.href, username: field.value })
}

export function reportLoginAttempt(form: HTMLFormElement | null, weak: boolean): void {
  const passwordInput = passwordToSave(visiblePasswordInputs(form))
  if (!passwordInput) {
    reportUsernameStep(form)
    return
  }
  rememberPassword(passwordInput)
  const usernameField = usernameForSave(passwordInput)
  const username = usernameField?.value ?? ''
  const password = passwordInput.value
  const key = `${username}\u0000${password}`
  const now = Date.now()
  const repeated = key === lastAttemptKey && now - lastAttemptAt < REPEATED_ATTEMPT_MS
  if (repeated && (weak || !lastAttemptWeak)) {
    return
  }
  lastAttemptKey = key
  lastAttemptAt = now
  lastAttemptWeak = weak
  watchRequests()
  ipcRenderer.send(PASSWORDS_LOGIN_ATTEMPT_CHANNEL, {
    url: location.href,
    username,
    password,
    hasUsernameField: usernameField !== null,
    weak
  })
}

function isClickControl(target: EventTarget): target is Element {
  if (target instanceof HTMLButtonElement) {
    return true
  }
  if (target instanceof HTMLInputElement) {
    return BUTTON_INPUT_TYPES.includes(inputTypeOf(target))
  }
  return target instanceof Element && target.getAttribute('role') === 'button'
}

function isSubmitControl(control: Element): boolean {
  if (control instanceof HTMLButtonElement) {
    return (control.getAttribute('type') ?? 'submit').toLowerCase() === 'submit'
  }
  if (control instanceof HTMLInputElement) {
    return ['submit', 'image'].includes(inputTypeOf(control))
  }
  return false
}

function isLink(target: EventTarget): boolean {
  return target instanceof HTMLAnchorElement && target.hasAttribute('href')
}

function isLinkOrField(target: EventTarget): boolean {
  if (target instanceof HTMLInputElement) {
    return !BUTTON_INPUT_TYPES.includes(inputTypeOf(target))
  }
  if (target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) {
    return true
  }
  return target instanceof HTMLLabelElement || isLink(target)
}

function cancelAttempt(): void {
  if (!lastAttemptKey || Date.now() - lastAttemptAt > LOGIN_WAIT_LIMIT_MS) {
    return
  }
  if (visiblePasswordInputs(null).length === 0) {
    return
  }
  lastAttemptKey = ''
  ipcRenderer.send(PASSWORDS_LOGIN_CANCEL_CHANNEL)
}

export function handlePointerUp(event: PointerEvent): void {
  if (!event.isTrusted || event.button !== 0 || !isTopFrame()) {
    return
  }
  const path = event.composedPath()
  const target = path[0]
  if (!(target instanceof Element) || path.some(isLinkOrField)) {
    return
  }
  reportLoginAttempt(closestForm(target), true)
}

export function handleClick(event: MouseEvent): void {
  const path = event.composedPath()
  const control = path.find(isClickControl)
  if (!control) {
    if (event.isTrusted && path.some(isLink)) {
      cancelAttempt()
    }
    return
  }
  const form = closestForm(control)
  if (isSubmitControl(control)) {
    reportLoginAttempt(form, false)
    return
  }
  if (event.isTrusted && isTopFrame()) {
    reportLoginAttempt(form, true)
  }
}
