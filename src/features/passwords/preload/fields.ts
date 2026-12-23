import { ipcRenderer } from 'electron'
import { PASSWORDS_FIELDS_INFO_CHANNEL } from '../shared/channels'
import type { PasswordFieldKind, PasswordFieldMessage, PasswordFillMessage, PasswordPageInfo } from '../shared/types'
import { isElementVisible } from './frame'

let lastFocusedInput: HTMLInputElement | null = null
let lastContextTarget: Element | null = null
let passwordWatchTimer: number | null = null

export function rememberFocusedInput(input: HTMLInputElement | null): void {
  lastFocusedInput = input
}

export function focusedInput(): HTMLInputElement | null {
  return lastFocusedInput
}

export function rememberContextTarget(element: Element | null): void {
  lastContextTarget = element
}

function autocompleteTokens(input: HTMLInputElement): string[] {
  const raw = input.getAttribute('autocomplete') ?? ''
  return raw
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 0)
}

export function inputTypeOf(input: HTMLInputElement): string {
  return (input.getAttribute('type') ?? 'text').toLowerCase()
}

function isTextInput(input: HTMLInputElement): boolean {
  if (input.disabled || input.readOnly) {
    return false
  }
  const type = inputTypeOf(input)
  if (type !== 'text' && type !== 'email' && type !== 'tel') {
    return false
  }
  return isElementVisible(input)
}

export function visiblePasswordInputs(scope: ParentNode): HTMLInputElement[] {
  const result: HTMLInputElement[] = []
  for (const item of Array.from(scope.querySelectorAll('input'))) {
    if (!(item instanceof HTMLInputElement)) {
      continue
    }
    if (inputTypeOf(item) !== 'password') {
      continue
    }
    if (item.disabled || item.readOnly) {
      continue
    }
    if (!isElementVisible(item)) {
      continue
    }
    result.push(item)
  }
  return result
}

function comesBefore(first: Node, second: Node): boolean {
  if (first === second) {
    return false
  }
  return (first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0
}

export function textCandidates(scope: ParentNode): HTMLInputElement[] {
  const result: HTMLInputElement[] = []
  for (const item of Array.from(scope.querySelectorAll('input'))) {
    if (!(item instanceof HTMLInputElement)) {
      continue
    }
    if (!isTextInput(item)) {
      continue
    }
    result.push(item)
  }
  return result
}

export function findUsernameFieldFor(passwordInput: HTMLInputElement): HTMLInputElement | null {
  const form = passwordInput.closest('form')
  let scope: ParentNode = document
  if (form) {
    scope = form
  }
  const candidates = textCandidates(scope)
  if (candidates.length === 0) {
    return null
  }
  for (const candidate of candidates) {
    const tokens = autocompleteTokens(candidate)
    if (tokens.includes('username') && comesBefore(candidate, passwordInput)) {
      return candidate
    }
  }
  for (const candidate of candidates) {
    if (comesBefore(candidate, passwordInput)) {
      return candidate
    }
  }
  for (const candidate of candidates) {
    const tokens = autocompleteTokens(candidate)
    if (tokens.includes('username')) {
      return candidate
    }
  }
  return candidates[0]
}

function formHasSubmitButton(form: HTMLFormElement): boolean {
  for (const button of Array.from(form.querySelectorAll('button, input'))) {
    if (button instanceof HTMLButtonElement) {
      const type = (button.getAttribute('type') ?? 'submit').toLowerCase()
      if (type === 'submit') {
        return true
      }
      continue
    }
    if (button instanceof HTMLInputElement) {
      const type = inputTypeOf(button)
      if (type === 'submit' || type === 'image') {
        return true
      }
    }
  }
  return false
}

export function isUsernameInput(input: HTMLInputElement): boolean {
  if (!isTextInput(input)) {
    return false
  }
  const tokens = autocompleteTokens(input)
  const form = input.closest('form')
  let scope: ParentNode = document
  if (form) {
    scope = form
  }
  const passwords = visiblePasswordInputs(scope)
  if (passwords.length > 0) {
    const chosen = findUsernameFieldFor(passwords[0])
    if (chosen === input) {
      return true
    }
    if (tokens.includes('username') || tokens.includes('email')) {
      return true
    }
    return false
  }
  if (tokens.includes('username')) {
    return true
  }
  if (!form) {
    return false
  }
  if (form.querySelector('input[type="search"]')) {
    return false
  }
  if (form.getAttribute('role') === 'search') {
    return false
  }
  const texts = textCandidates(form)
  if (texts.length !== 1) {
    return false
  }
  if (!formHasSubmitButton(form)) {
    return false
  }
  if (inputTypeOf(input) === 'email') {
    return true
  }
  const identifier = `${input.name} ${input.id}`.toLowerCase()
  if (/user|email|login|account/.test(identifier)) {
    return true
  }
  return false
}

function classifyNewPassword(input: HTMLInputElement, scope: ParentNode): boolean {
  const tokens = autocompleteTokens(input)
  if (tokens.includes('new-password')) {
    return true
  }
  const identifier = `${input.name} ${input.id} ${input.getAttribute('placeholder') ?? ''}`.toLowerCase()
  if (/new.?password|confirm.?password|repeat.?password|retype.?password/.test(identifier)) {
    return true
  }
  if (visiblePasswordInputs(scope).length >= 2) {
    return true
  }
  return false
}

export function classifyInput(input: HTMLInputElement): PasswordFieldKind | null {
  if (input.disabled || input.readOnly) {
    return null
  }
  if (!isElementVisible(input)) {
    return null
  }
  const type = inputTypeOf(input)
  if (type === 'password') {
    const form = input.closest('form')
    let scope: ParentNode = document
    if (form) {
      scope = form
    }
    if (classifyNewPassword(input, scope)) {
      return 'new-password'
    }
    return 'password'
  }
  if (type === 'text' || type === 'email' || type === 'tel') {
    if (isUsernameInput(input)) {
      return 'username'
    }
  }
  return null
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    return true
  }
  if (target instanceof HTMLElement) {
    if (target.isContentEditable) {
      return true
    }
    if (target.getAttribute('contenteditable') !== null) {
      return true
    }
  }
  return false
}

function usernameFieldForInput(input: HTMLInputElement, kind: PasswordFieldKind): HTMLInputElement | null {
  if (kind === 'username') {
    return input
  }
  return findUsernameFieldFor(input)
}

export function buildFieldMessage(
  input: HTMLInputElement,
  kind: PasswordFieldKind
): Omit<PasswordFieldMessage, 'rect'> | null {
  const form = input.closest('form')
  let scope: ParentNode = document
  if (form) {
    scope = form
  }
  const passwords = visiblePasswordInputs(scope)
  const usernameField = usernameFieldForInput(input, kind)
  let usernameValue = ''
  if (usernameField) {
    usernameValue = usernameField.value
  }
  let hasUsernameField = false
  if (usernameField) {
    hasUsernameField = true
  }
  return {
    kind,
    hasPasswordField: passwords.length > 0,
    hasUsernameField,
    usernameValue
  }
}

export function resetWatch(): void {
  if (passwordWatchTimer !== null) {
    window.clearInterval(passwordWatchTimer)
    passwordWatchTimer = null
  }
}

function startPasswordWatch(): void {
  if (passwordWatchTimer !== null) {
    return
  }
  const startedAt = Date.now()
  passwordWatchTimer = window.setInterval(() => {
    if (Date.now() - startedAt > 12000) {
      resetWatch()
      return
    }
    if (visiblePasswordInputs(document).length > 0) {
      resetWatch()
      sendFieldsInfo()
    }
  }, 300)
}

export function sendFieldsInfo(): void {
  const hasPasswordField = visiblePasswordInputs(document).length > 0
  let hasUsernameField = false
  for (const candidate of textCandidates(document)) {
    if (isUsernameInput(candidate)) {
      hasUsernameField = true
      break
    }
  }
  ipcRenderer.send(PASSWORDS_FIELDS_INFO_CHANNEL, { hasPasswordField, hasUsernameField })
}

function currentPasswordTarget(): HTMLInputElement | null {
  const active = document.activeElement
  if (active instanceof HTMLInputElement && inputTypeOf(active) === 'password' && isElementVisible(active)) {
    return active
  }
  if (lastContextTarget instanceof HTMLInputElement && inputTypeOf(lastContextTarget) === 'password') {
    if (isElementVisible(lastContextTarget)) {
      return lastContextTarget
    }
  }
  if (lastFocusedInput && inputTypeOf(lastFocusedInput) === 'password' && isElementVisible(lastFocusedInput)) {
    return lastFocusedInput
  }
  const all = visiblePasswordInputs(document)
  if (all.length > 0) {
    return all[0]
  }
  return null
}

function currentUsernameTarget(): HTMLInputElement | null {
  if (lastContextTarget instanceof HTMLInputElement && isTextInput(lastContextTarget)) {
    if (isUsernameInput(lastContextTarget)) {
      return lastContextTarget
    }
  }
  if (lastFocusedInput && isTextInput(lastFocusedInput) && isUsernameInput(lastFocusedInput)) {
    return lastFocusedInput
  }
  const passwordTarget = currentPasswordTarget()
  if (passwordTarget) {
    const username = findUsernameFieldFor(passwordTarget)
    if (username) {
      return username
    }
  }
  for (const candidate of textCandidates(document)) {
    if (isUsernameInput(candidate)) {
      return candidate
    }
  }
  return null
}

function setInputValue(input: HTMLInputElement, value: string): void {
  const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')
  if (descriptor && descriptor.set) {
    descriptor.set.call(input, value)
  } else {
    input.value = value
  }
  input.dispatchEvent(new Event('input', { bubbles: true }))
  input.dispatchEvent(new Event('change', { bubbles: true }))
}

export function applyFill(message: PasswordFillMessage): void {
  if (message.mode === 'login' || message.mode === 'username') {
    const usernameTarget = currentUsernameTarget()
    if (usernameTarget && message.username !== undefined) {
      setInputValue(usernameTarget, message.username)
    }
    if (message.mode === 'username') {
      if (visiblePasswordInputs(document).length === 0) {
        startPasswordWatch()
      }
      return
    }
    const passwordTarget = currentPasswordTarget()
    if (passwordTarget && message.password !== undefined) {
      setInputValue(passwordTarget, message.password)
      sendFieldsInfo()
    } else {
      startPasswordWatch()
    }
    return
  }
  if (message.mode === 'password') {
    const passwordTarget = currentPasswordTarget()
    if (passwordTarget && message.password !== undefined) {
      setInputValue(passwordTarget, message.password)
      sendFieldsInfo()
    }
    return
  }
  const passwordTarget = currentPasswordTarget()
  if (!passwordTarget || message.password === undefined) {
    return
  }
  setInputValue(passwordTarget, message.password)
  const form = passwordTarget.closest('form')
  if (form) {
    for (const other of visiblePasswordInputs(form)) {
      if (other !== passwordTarget) {
        setInputValue(other, message.password)
      }
    }
  }
  sendFieldsInfo()
}

export function classifyContextKind(element: Element): PasswordFieldKind | 'none' {
  if (element instanceof HTMLInputElement) {
    const classified = classifyInput(element)
    if (classified) {
      return classified
    }
    if (inputTypeOf(element) === 'password') {
      return 'password'
    }
    return 'none'
  }
  return 'none'
}

export function pageInfo(): PasswordPageInfo {
  let hasUsernameField = false
  for (const candidate of textCandidates(document)) {
    if (isUsernameInput(candidate)) {
      hasUsernameField = true
      break
    }
  }
  return {
    url: location.href,
    hasPasswordField: visiblePasswordInputs(document).length > 0,
    hasUsernameField
  }
}
