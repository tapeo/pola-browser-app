import fs from 'node:fs'
import { BrowserWindow, shell } from 'electron'
import { t } from '@/shared/main/i18n'
import { showMessage, showOpen, showSave } from '@/shared/main/dialogs'
import { getMainWindow } from '@/features/shell/main'
import { formatPasswordsCsv, parsePasswordsCsv } from '../shared/csv'
import type {
  PasswordEntry,
  PasswordEntryMeta,
  PasswordImportResult,
  PasswordListResult
} from '../shared/types'
import { hideOverlay } from './overlay'
import { clearPrompts, closeMenu, promptById, removePrompt } from './overlay-sync'
import { closePanel } from './panel'
import { copySecret } from './clipboard'
import { verifyUser } from './platform'
import {
  bumpRevision,
  ensureVault,
  featureEnabled,
  notify,
  runtime,
  translateVaultError,
  withVaultErrors
} from './runtime'

const IMPORT_MAX_BYTES = 10 * 1024 * 1024

function metaOf(entry: PasswordEntry): PasswordEntryMeta {
  return {
    id: entry.id,
    site: entry.site,
    url: entry.url,
    username: entry.username,
    profileId: entry.profileId,
    secured: entry.secured,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
    lastUsedAt: entry.lastUsedAt
  }
}

export async function setEnabled(enabled: boolean): Promise<void> {
  const handle = runtime.settingsHandle
  if (!handle) {
    return
  }
  handle.update((draft) => {
    draft.enabled = enabled
  })
  if (!enabled) {
    closeMenu(false)
    closePanel(false)
    clearPrompts()
    hideOverlay()
  }
  notify()
}

export async function listPasswords(): Promise<PasswordListResult> {
  const current = await ensureVault()
  if (!current) {
    return { entries: [], enabled: featureEnabled(), supported: runtime.supported, corrupted: false }
  }
  return {
    entries: current.entries().map(metaOf),
    enabled: featureEnabled(),
    supported: runtime.supported,
    corrupted: current.isCorrupted
  }
}

export function parseSiteInput(raw: string): { site: string; url: string; secured: boolean } | null {
  const text = raw.trim()
  if (!text) {
    return null
  }
  let candidate = text
  if (!text.includes('://')) {
    candidate = `https://${text}`
  }
  let parsed: URL
  try {
    parsed = new URL(candidate)
  } catch {
    return null
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null
  }
  if (!parsed.hostname) {
    return null
  }
  return {
    site: parsed.hostname.toLowerCase(),
    url: parsed.origin,
    secured: parsed.protocol === 'https:'
  }
}

export async function addPassword(input: {
  site: string
  username: string
  password: string
}): Promise<PasswordEntryMeta> {
  const parsed = parseSiteInput(input.site)
  if (!parsed) {
    throw new Error(t('Enter a valid site address.'))
  }
  const current = await ensureVault()
  if (!current) {
    throw new Error(t('Pola cannot store passwords on this computer because no secure keyring is available.'))
  }
  const entry = await withVaultErrors(() =>
    current.addEntry({
      site: parsed.site,
      url: parsed.url,
      username: input.username,
      password: input.password,
      profileId: null,
      secured: parsed.secured
    })
  )
  bumpRevision()
  notify()
  return metaOf(entry)
}

export async function updatePassword(input: {
  id: string
  site: string
  username: string
  password: string
}): Promise<PasswordEntryMeta> {
  const parsed = parseSiteInput(input.site)
  if (!parsed) {
    throw new Error(t('Enter a valid site address.'))
  }
  const current = await ensureVault()
  if (!current) {
    throw new Error(t('Pola cannot store passwords on this computer because no secure keyring is available.'))
  }
  const entry = await withVaultErrors(() =>
    current.updateEntry(input.id, {
      site: parsed.site,
      url: parsed.url,
      username: input.username,
      password: input.password
    })
  )
  bumpRevision()
  notify()
  return metaOf(entry)
}

export async function removePassword(id: string): Promise<boolean> {
  const current = await ensureVault()
  if (!current) {
    return false
  }
  const removed = await withVaultErrors(() => current.removeEntry(id))
  if (removed) {
    bumpRevision()
    notify()
  }
  return removed
}

export async function revealPassword(id: string): Promise<string | null> {
  const verified = await verifyUser(t('Show password'))
  if (!verified) {
    throw new Error(t('Authentication was canceled.'))
  }
  const current = await ensureVault()
  if (!current) {
    return null
  }
  const entry = current.entries().find((item) => item.id === id)
  if (!entry) {
    throw new Error(t('Password not found.'))
  }
  return entry.password
}

export async function copyPassword(id: string): Promise<boolean> {
  const verified = await verifyUser(t('Copy password'))
  if (!verified) {
    throw new Error(t('Authentication was canceled.'))
  }
  const current = await ensureVault()
  if (!current) {
    return false
  }
  const entry = current.entries().find((item) => item.id === id)
  if (!entry) {
    throw new Error(t('Password not found.'))
  }
  await copySecret(entry.password)
  if (!current.isCorrupted) {
    current.recordUsage(id)
  }
  return true
}

export async function exportPasswords(): Promise<string | null> {
  const verified = await verifyUser(t('Export passwords'))
  if (!verified) {
    throw new Error(t('Authentication was canceled.'))
  }
  const current = await ensureVault()
  if (!current) {
    return null
  }
  const rows = current.entries().map((entry) => {
    let url = entry.url
    if (!url) {
      url = entry.site
    }
    return {
      name: entry.site,
      url,
      username: entry.username,
      password: entry.password,
      note: ''
    }
  })
  const window = BrowserWindow.getFocusedWindow() ?? getMainWindow()
  const target = showSave(window, {
    title: t('Export passwords'),
    defaultPath: 'pola-passwords.csv',
    buttonLabel: t('Export CSV'),
    filters: [{ name: t('CSV files'), extensions: ['csv'] }]
  })
  if (!target) {
    return null
  }
  await fs.promises.writeFile(target, formatPasswordsCsv(rows), { encoding: 'utf8', mode: 0o600 })
  return target
}

function normalizeImportRows(rows: { url: string; username: string; password: string }[]): {
  rows: { site: string; url: string; username: string; password: string; secured: boolean }[]
  skipped: number
} {
  const normalized: { site: string; url: string; username: string; password: string; secured: boolean }[] = []
  let skipped = 0
  for (const row of rows) {
    let parsed: URL
    try {
      let candidate = row.url.trim()
      if (!candidate.includes('://')) {
        candidate = `https://${candidate}`
      }
      parsed = new URL(candidate)
    } catch {
      skipped += 1
      continue
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      skipped += 1
      continue
    }
    if (!parsed.hostname || !row.password) {
      skipped += 1
      continue
    }
    normalized.push({
      site: parsed.hostname.toLowerCase(),
      url: parsed.origin,
      username: row.username,
      password: row.password,
      secured: parsed.protocol === 'https:'
    })
  }
  return { rows: normalized, skipped }
}

export async function importPasswords(): Promise<PasswordImportResult | null> {
  const window = BrowserWindow.getFocusedWindow() ?? getMainWindow()
  const result = await showOpen(window, {
    title: t('Import CSV'),
    properties: ['openFile'],
    filters: [{ name: t('CSV files'), extensions: ['csv'] }]
  })
  if (result.canceled || result.filePaths.length === 0) {
    return null
  }
  const filePath = result.filePaths[0]
  const stat = await fs.promises.stat(filePath)
  if (stat.size > IMPORT_MAX_BYTES) {
    throw new Error(t('No passwords found in the file.'))
  }
  const text = await fs.promises.readFile(filePath, 'utf8')
  const parsed = parsePasswordsCsv(text)
  if (parsed.length === 0) {
    throw new Error(t('No passwords found in the file.'))
  }
  const normalized = normalizeImportRows(parsed)
  if (normalized.rows.length === 0) {
    throw new Error(t('No passwords found in the file.'))
  }
  const current = await ensureVault()
  if (!current) {
    throw new Error(t('Pola cannot store passwords on this computer because no secure keyring is available.'))
  }
  const saved = await withVaultErrors(() => current.importEntries(normalized.rows))
  bumpRevision()
  notify()
  let trashed = false
  const answer = await showMessage(window, {
    type: 'question',
    buttons: [t('Move to Trash'), t('Keep')],
    defaultId: 0,
    cancelId: 1,
    message: t('Move the exported CSV to the Trash?'),
    detail: t('The file contains your passwords in plain text.')
  })
  if (answer.response === 0) {
    try {
      await shell.trashItem(filePath)
      trashed = true
    } catch {
      trashed = false
    }
  }
  return { imported: saved.imported, skipped: normalized.skipped, trashed }
}

export async function promptSave(username: string, id?: number): Promise<boolean> {
  const prompt = promptById(id)
  if (!prompt) {
    return false
  }
  const current = await ensureVault()
  if (!current) {
    return false
  }
  try {
    await current.saveLogin({
      site: prompt.site,
      url: prompt.url,
      username,
      password: prompt.password,
      profileId: prompt.profileId,
      secured: prompt.secured
    })
  } catch (error) {
    throw translateVaultError(error)
  }
  removePrompt(prompt.contentsId)
  bumpRevision()
  return true
}

export function promptDismiss(id?: number): boolean {
  const prompt = promptById(id)
  if (!prompt) {
    return false
  }
  removePrompt(prompt.contentsId)
  return true
}

export async function promptNever(id?: number): Promise<boolean> {
  const prompt = promptById(id)
  if (!prompt) {
    return false
  }
  const current = await ensureVault()
  if (current) {
    try {
      await current.blockSite(prompt.site)
    } catch (error) {
      throw translateVaultError(error)
    }
  }
  removePrompt(prompt.contentsId)
  return true
}

