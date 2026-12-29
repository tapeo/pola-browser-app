export type PasswordFieldKind = 'login' | 'username' | 'password' | 'new-password'

export interface PasswordEntry {
  id: string
  site: string
  url: string
  username: string
  password: string
  profileId: string | null
  secured: boolean
  createdAt: number
  updatedAt: number
  lastUsedAt: number
}

export interface PasswordEntryMeta {
  id: string
  site: string
  url: string
  username: string
  profileId: string | null
  secured: boolean
  createdAt: number
  updatedAt: number
  lastUsedAt: number
}

export interface PasswordVaultData {
  entries: PasswordEntry[]
  blockedSites: string[]
}

export interface PasswordVaultStatus {
  corrupted: boolean
}

export interface PasswordFieldMessage {
  kind: PasswordFieldKind
  rect: { x: number; y: number; width: number; height: number }
  hasPasswordField: boolean
  hasUsernameField: boolean
  usernameValue: string
}

export interface PasswordContextMessage {
  kind: PasswordFieldKind | 'none'
  rect: { x: number; y: number; width: number; height: number } | null
}

export interface PasswordMenuKeyMessage {
  key: 'ArrowDown' | 'ArrowUp' | 'Enter' | 'Escape'
}

export interface PasswordSessionMessage {
  open: boolean
}

export interface PasswordFillMessage {
  mode: 'login' | 'password' | 'new-password' | 'username'
  username?: string
  password?: string
}

export interface PasswordLoginAttemptMessage {
  url: string
  username: string
  password: string
  hasUsernameField: boolean
  weak: boolean
}

export interface PasswordPageInfo {
  url: string
  hasPasswordField: boolean
  hasUsernameField: boolean
  requested: boolean
}

export interface PasswordUsernameMessage {
  url: string
  username: string
}

export interface PasswordListResult {
  entries: PasswordEntryMeta[]
  enabled: boolean
  supported: boolean
  corrupted: boolean
}

export interface PasswordImportResult {
  imported: number
  skipped: number
  trashed: boolean
}

export const LOGIN_WAIT_LIMIT_MS = 15000

export const PENDING_CHOICE_TTL_MS = 120000

export const VAULT_CORRUPTED_ERROR = 'vault-corrupted'
export const VAULT_DUPLICATE_ERROR = 'vault-duplicate'
export const VAULT_UNAVAILABLE_ERROR = 'vault-unavailable'
