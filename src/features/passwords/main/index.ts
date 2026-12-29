import { ipcMain } from 'electron'
import { z } from 'zod'
import type { FeatureContext } from '@/shared/main/feature'
import type { SliceHandle } from '@/shared/main/store'
import { getTabManager, getTabManagers, onTabManagerCreated } from '@/features/tabs/main'
import {
  PASSWORDS_CONTEXT_CHANNEL,
  PASSWORDS_DISMISS_CHANNEL,
  PASSWORDS_FIELD_CHANNEL,
  PASSWORDS_FIELDS_INFO_CHANNEL,
  PASSWORDS_LOGIN_ATTEMPT_CHANNEL,
  PASSWORDS_LOGIN_CANCEL_CHANNEL,
  PASSWORDS_MENU_KEY_CHANNEL,
  PASSWORDS_PAGE_INFO_CHANNEL,
  PASSWORDS_USERNAME_CHANNEL
} from '../shared/channels'
import type {
  PasswordContextMessage,
  PasswordFieldKind,
  PasswordFieldMessage,
  PasswordLoginAttemptMessage,
  PasswordMenuKeyMessage
} from '../shared/types'
import type { PasswordsSettings } from './runtime'
import { registerPasswordsCommands } from './commands'
import {
  configurePasswords,
  flushVault,
  initService,
  stopService
} from './lifecycle'
import {
  handleContextMessage,
  pageContextMenuItems
} from './context-menu'
import {
  handleDismiss,
  handleFieldMessage,
  handleMenuKey
} from './menu'
import {
  handleFieldsInfo,
  handleLoginAttempt,
  handleLoginCancel,
  handleUsernameStep,
  handlePageInfoReply
} from './login'
import { passwordsOverlayViewState, syncOverlay } from './overlay-sync'
import { passwordsViewState, runtime } from './runtime'

export { setPasswordsAuthOverride } from './platform'

const passwordsSettingsSchema = z.object({ enabled: z.boolean() })

const FIELD_KINDS: PasswordFieldKind[] = ['login', 'username', 'password', 'new-password']

let settingsHandle: SliceHandle<PasswordsSettings> | null = null
let ipcCleanup: (() => void) | null = null
let layoutCleanup: (() => void) | null = null

function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== 'object') {
    return null
  }
  return value as Record<string, unknown>
}

function isRect(value: unknown): value is { x: number; y: number; width: number; height: number } {
  const data = asRecord(value)
  if (!data) {
    return false
  }
  return (
    typeof data.x === 'number' &&
    typeof data.y === 'number' &&
    typeof data.width === 'number' &&
    typeof data.height === 'number'
  )
}

function parseFieldMessage(payload: unknown): PasswordFieldMessage | null {
  const data = asRecord(payload)
  if (!data) {
    return null
  }
  const kind = data.kind
  if (typeof kind !== 'string' || !FIELD_KINDS.includes(kind as PasswordFieldKind)) {
    return null
  }
  if (!isRect(data.rect)) {
    return null
  }
  if (typeof data.hasPasswordField !== 'boolean' || typeof data.hasUsernameField !== 'boolean') {
    return null
  }
  let usernameValue = ''
  if (typeof data.usernameValue === 'string') {
    usernameValue = data.usernameValue
  }
  return {
    kind: kind as PasswordFieldKind,
    rect: data.rect,
    hasPasswordField: data.hasPasswordField,
    hasUsernameField: data.hasUsernameField,
    usernameValue
  }
}

function parseMenuKey(payload: unknown): PasswordMenuKeyMessage | null {
  const data = asRecord(payload)
  if (!data) {
    return null
  }
  const key = data.key
  if (key !== 'ArrowDown' && key !== 'ArrowUp' && key !== 'Enter' && key !== 'Escape') {
    return null
  }
  return { key }
}

function parseLoginAttempt(payload: unknown): PasswordLoginAttemptMessage | null {
  const data = asRecord(payload)
  if (!data) {
    return null
  }
  if (
    typeof data.url !== 'string' ||
    typeof data.username !== 'string' ||
    typeof data.password !== 'string'
  ) {
    return null
  }
  let hasUsernameField = false
  if (data.hasUsernameField === true) {
    hasUsernameField = true
  }
  return {
    url: data.url,
    username: data.username,
    password: data.password,
    hasUsernameField,
    weak: data.weak === true
  }
}

function parseContextMessage(payload: unknown): PasswordContextMessage | null {
  const data = asRecord(payload)
  if (!data) {
    return null
  }
  const kind = data.kind
  if (typeof kind !== 'string') {
    return null
  }
  const allowed = kind === 'none' || FIELD_KINDS.includes(kind as PasswordFieldKind)
  if (!allowed) {
    return null
  }
  let rect: PasswordContextMessage['rect'] = null
  if (isRect(data.rect)) {
    rect = data.rect
  }
  return { kind: kind as PasswordContextMessage['kind'], rect }
}

function installIpcHandlers(): () => void {
  const onField = (event: Electron.IpcMainEvent, payload: unknown): void => {
    const message = parseFieldMessage(payload)
    if (!message) {
      return
    }
    handleFieldMessage(event.sender, event.senderFrame, message)
  }
  const onDismiss = (event: Electron.IpcMainEvent): void => {
    handleDismiss(event.sender, event.senderFrame)
  }
  const onMenuKey = (event: Electron.IpcMainEvent, payload: unknown): void => {
    const message = parseMenuKey(payload)
    if (!message) {
      return
    }
    handleMenuKey(event.sender, event.senderFrame, message)
  }
  const onFieldsInfo = (event: Electron.IpcMainEvent, payload: unknown): void => {
    const data = asRecord(payload)
    if (!data) {
      return
    }
    if (typeof data.hasPasswordField !== 'boolean') {
      return
    }
    let hasUsernameField = false
    if (data.hasUsernameField === true) {
      hasUsernameField = true
    }
    runtime.fieldsInfo.set(event.sender.id, {
      hasPasswordField: data.hasPasswordField,
      hasUsernameField
    })
    handleFieldsInfo(event.sender, event.senderFrame, {
      hasPasswordField: data.hasPasswordField,
      hasUsernameField
    })
  }
  const onLoginAttempt = (event: Electron.IpcMainEvent, payload: unknown): void => {
    const message = parseLoginAttempt(payload)
    if (!message) {
      return
    }
    handleLoginAttempt(event.sender, event.senderFrame, message)
  }
  const onUsername = (event: Electron.IpcMainEvent, payload: unknown): void => {
    const data = asRecord(payload)
    if (!data || typeof data.url !== 'string' || typeof data.username !== 'string') {
      return
    }
    handleUsernameStep(event.sender, event.senderFrame, { url: data.url, username: data.username })
  }
  const onLoginCancel = (event: Electron.IpcMainEvent): void => {
    handleLoginCancel(event.sender, event.senderFrame)
  }
  const onPageInfo = (event: Electron.IpcMainEvent, payload: unknown): void => {
    handlePageInfoReply(event.senderFrame, payload)
  }
  const onContext = (event: Electron.IpcMainEvent, payload: unknown): void => {
    const message = parseContextMessage(payload)
    if (!message) {
      return
    }
    handleContextMessage(event.sender, event.senderFrame, message)
  }
  ipcMain.on(PASSWORDS_FIELD_CHANNEL, onField)
  ipcMain.on(PASSWORDS_DISMISS_CHANNEL, onDismiss)
  ipcMain.on(PASSWORDS_MENU_KEY_CHANNEL, onMenuKey)
  ipcMain.on(PASSWORDS_FIELDS_INFO_CHANNEL, onFieldsInfo)
  ipcMain.on(PASSWORDS_LOGIN_ATTEMPT_CHANNEL, onLoginAttempt)
  ipcMain.on(PASSWORDS_LOGIN_CANCEL_CHANNEL, onLoginCancel)
  ipcMain.on(PASSWORDS_USERNAME_CHANNEL, onUsername)
  ipcMain.on(PASSWORDS_PAGE_INFO_CHANNEL, onPageInfo)
  ipcMain.on(PASSWORDS_CONTEXT_CHANNEL, onContext)
  return () => {
    ipcMain.removeListener(PASSWORDS_FIELD_CHANNEL, onField)
    ipcMain.removeListener(PASSWORDS_DISMISS_CHANNEL, onDismiss)
    ipcMain.removeListener(PASSWORDS_MENU_KEY_CHANNEL, onMenuKey)
    ipcMain.removeListener(PASSWORDS_FIELDS_INFO_CHANNEL, onFieldsInfo)
    ipcMain.removeListener(PASSWORDS_LOGIN_ATTEMPT_CHANNEL, onLoginAttempt)
    ipcMain.removeListener(PASSWORDS_LOGIN_CANCEL_CHANNEL, onLoginCancel)
    ipcMain.removeListener(PASSWORDS_USERNAME_CHANNEL, onUsername)
    ipcMain.removeListener(PASSWORDS_PAGE_INFO_CHANNEL, onPageInfo)
    ipcMain.removeListener(PASSWORDS_CONTEXT_CHANNEL, onContext)
  }
}

export function registerPasswords(ctx: FeatureContext): void {
  settingsHandle = ctx.store.register<PasswordsSettings>('passwords', {
    version: 1,
    schema: passwordsSettingsSchema,
    createDefault: () => ({ enabled: true })
  })
  initService(ctx, settingsHandle)
  ctx.view.register(() => ({
    passwords: passwordsViewState(),
    passwordsOverlay: passwordsOverlayViewState()
  }))
  registerPasswordsCommands(ctx)
  const applyMenuHook = (manager: ReturnType<typeof getTabManager>): void => {
    manager.addPageContextMenuHook((webContents, params) => pageContextMenuItems(webContents, params))
  }
  for (const manager of getTabManagers()) {
    applyMenuHook(manager)
  }
  onTabManagerCreated((manager) => applyMenuHook(manager))
  ipcCleanup = installIpcHandlers()
  layoutCleanup = ctx.layout.onChange(() => {
    syncOverlay()
  })
}

export function startPasswords(): void {
  configurePasswords()
}

export async function stopPasswords(): Promise<void> {
  if (ipcCleanup) {
    ipcCleanup()
    ipcCleanup = null
  }
  if (layoutCleanup) {
    layoutCleanup()
    layoutCleanup = null
  }
  stopService()
  await flushVault()
}
