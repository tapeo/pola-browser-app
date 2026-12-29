import { app, type WebContents } from 'electron'
import type { FeatureContext } from '@/shared/main/feature'
import type { SliceHandle } from '@/shared/main/store'
import type { Rect } from '@/shared/common/types'
import { t } from '@/shared/main/i18n'
import { isAsyncSecureStorageAvailable, isSecureStorageAvailable } from '@/shared/main/secure-storage'
import type { PasswordEntry, PasswordFieldKind, PasswordVaultStatus } from '../shared/types'
import { VAULT_CORRUPTED_ERROR, VAULT_DUPLICATE_ERROR, VAULT_UNAVAILABLE_ERROR } from '../shared/types'
import { safeStorageKeyProtector } from './codec'
import type { PageContext } from './sites'
import { PasswordVault } from './vault'

export interface PasswordsSettings {
  enabled: boolean
}

export type MenuItem =
  | { kind: 'entry'; entry: PasswordEntry }
  | { kind: 'generate'; password: string }
  | { kind: 'search' }

export interface ActiveMenu {
  contents: WebContents
  contentsId: number
  frame: Electron.WebFrameMain
  page: PageContext
  rect: Rect
  kind: PasswordFieldKind
  hasPasswordField: boolean
  usernameValue: string
  items: MenuItem[]
  selected: number
}

export interface ActivePanel {
  contents: WebContents
  contentsId: number
  frame: Electron.WebFrameMain
  page: PageContext
  rect: Rect | null
  kind: PasswordFieldKind | null
  hasPasswordField: boolean
  usernameValue: string
}

export interface PageFieldsInfo {
  hasPasswordField: boolean
  hasUsernameField: boolean
}

export interface SavePrompt {
  id: number
  contents: WebContents
  contentsId: number
  site: string
  url: string
  secured: boolean
  username: string
  password: string
  profileId: string | null
  variant: 'save' | 'update'
  loginUrl: string
  landingUrl: string
  shownAt: number
}

export interface PendingLogin {
  id: number
  contents: WebContents
  contentsId: number
  attemptKey: string
  reachedUrl: string
  pageUrl: string
  site: string
  url: string
  secured: boolean
  username: string
  password: string
  profileId: string | null
  weak: boolean
  deadline: number
  fullLoad: boolean
  waited: boolean
  confirming: boolean
  timer: ReturnType<typeof setTimeout> | null
  requestId: number | null
}

export interface PendingChoice {
  pageUrl: string
  username: string
  password: string
  expiresAt: number
}

export interface RememberedUsername {
  domain: string
  username: string
  expiresAt: number
}

export interface PageInfoWaiter {
  pending: PendingLogin
  timer: ReturnType<typeof setTimeout>
}

export interface ContextTarget {
  frame: Electron.WebFrameMain
  frameUrl: string
  kind: PasswordFieldKind | 'none'
  rect: Rect | null
}

export interface RuntimeState {
  ctx: FeatureContext | null
  settingsHandle: SliceHandle<PasswordsSettings> | null
  supported: boolean
  revision: number
  vault: PasswordVault | null
  activeMenu: ActiveMenu | null
  activePanel: ActivePanel | null
  addSite: string | null
  promptSeq: number
  loginSeq: number
  pageInfoSeq: number
  fieldSeq: number
  prompts: Map<number, SavePrompt>
  pendingLogins: Map<number, PendingLogin>
  pendingChoices: Map<number, PendingChoice>
  usernames: Map<number, RememberedUsername>
  pageInfoWaiters: Map<number, PageInfoWaiter>
  contextTargets: Map<number, ContextTarget>
  fieldsInfo: Map<number, PageFieldsInfo>
  watchedContents: WeakSet<WebContents>
  fieldSuppressUntil: Map<number, number>
}

export const runtime: RuntimeState = {
  ctx: null,
  settingsHandle: null,
  supported: false,
  revision: 0,
  vault: null,
  activeMenu: null,
  activePanel: null,
  addSite: null,
  promptSeq: 0,
  loginSeq: 0,
  pageInfoSeq: 0,
  fieldSeq: 0,
  prompts: new Map(),
  pendingLogins: new Map(),
  pendingChoices: new Map(),
  usernames: new Map(),
  pageInfoWaiters: new Map(),
  contextTargets: new Map(),
  fieldsInfo: new Map(),
  watchedContents: new WeakSet(),
  fieldSuppressUntil: new Map()
}

export function notify(): void {
  runtime.ctx?.ui.notify()
}

export function featureEnabled(): boolean {
  if (!runtime.settingsHandle) {
    return false
  }
  return runtime.settingsHandle.get().enabled
}

export function isActive(): boolean {
  return runtime.supported && featureEnabled()
}

export function passwordsViewState(): {
  enabled: boolean
  supported: boolean
  revision: number
  addSite: string | null
} {
  return {
    enabled: featureEnabled(),
    supported: runtime.supported,
    revision: runtime.revision,
    addSite: runtime.addSite
  }
}

export function bumpRevision(): void {
  runtime.revision += 1
}

export function getVault(): PasswordVault {
  if (!runtime.vault) {
    runtime.vault = new PasswordVault({
      dir: app.getPath('userData'),
      protector: safeStorageKeyProtector
    })
  }
  return runtime.vault
}

export function setSupported(next: boolean): void {
  if (next === runtime.supported) {
    return
  }
  runtime.supported = next
  notify()
}

export async function ensureVault(): Promise<PasswordVault | null> {
  const available = await isAsyncSecureStorageAvailable()
  setSupported(available)
  if (!available) {
    return null
  }
  const current = getVault()
  await current.ensureLoaded()
  return current
}

export function initialSupported(): boolean {
  runtime.supported = isSecureStorageAvailable()
  return runtime.supported
}

export function translateVaultError(error: unknown): Error {
  let message = ''
  if (error instanceof Error) {
    message = error.message
  } else {
    message = String(error)
  }
  if (message === VAULT_CORRUPTED_ERROR) {
    return new Error(t('Pola cannot read the password vault and will not overwrite it.'))
  }
  if (message === VAULT_DUPLICATE_ERROR) {
    return new Error(t('A password for this site and username already exists.'))
  }
  if (message === VAULT_UNAVAILABLE_ERROR) {
    return new Error(t('Pola cannot store passwords on this computer because no secure keyring is available.'))
  }
  if (error instanceof Error) {
    return error
  }
  return new Error(message)
}

export async function withVaultErrors<T>(action: () => Promise<T>): Promise<T> {
  try {
    return await action()
  } catch (error) {
    throw translateVaultError(error)
  }
}

export function vaultStatus(): PasswordVaultStatus | null {
  if (!runtime.vault) {
    return null
  }
  return runtime.vault.status()
}
