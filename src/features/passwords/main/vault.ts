import fs from 'node:fs'
import path from 'node:path'
import type { PasswordEntry, PasswordVaultData, PasswordVaultStatus } from '../shared/types'
import { VAULT_CORRUPTED_ERROR, VAULT_DUPLICATE_ERROR, VAULT_UNAVAILABLE_ERROR } from '../shared/types'
import { decryptVaultData, encryptVaultData, formatVaultFile, parseVaultFile, randomVaultId, randomVaultKey } from './vault-format'

const LAST_USED_DEBOUNCE_MS = 5000

export interface VaultKeyProtector {
  available(): Promise<boolean>
  protectKey(keyBase64: string): Promise<string | null>
  unprotectKey(blob: string): Promise<string | null>
}

export interface PasswordVaultOptions {
  dir: string
  protector: VaultKeyProtector
  now?: () => number
  newId?: () => string
  lastUsedDebounceMs?: number
}

export interface PasswordSaveInput {
  site: string
  url: string
  username: string
  password: string
  profileId: string | null
  secured: boolean
}

export interface PasswordUpdateInput {
  site?: string
  url?: string
  username?: string
  password?: string
}

export interface PasswordImportRow {
  site: string
  url: string
  username: string
  password: string
  secured: boolean
}

export interface PasswordLoginSaveResult {
  entry: PasswordEntry
  action: 'added' | 'updated' | 'unchanged'
}

function freshData(): PasswordVaultData {
  return { entries: [], blockedSites: [] }
}


export class PasswordVault {
  private readonly dir: string
  private readonly filePath: string
  private readonly backupPath: string
  private readonly tempPath: string
  private readonly protector: VaultKeyProtector
  private readonly now: () => number
  private readonly newId: () => string
  private readonly lastUsedDebounceMs: number

  private data: PasswordVaultData = freshData()
  private key: Buffer | null = null
  private keyBlob = ''
  private loaded = false
  private loading: Promise<void> | null = null
  private corrupted = false
  private writeChain: Promise<void> = Promise.resolve()
  private lastUsedTimer: ReturnType<typeof setTimeout> | null = null
  private lastUsedDirty = false

  constructor(options: PasswordVaultOptions) {
    this.dir = options.dir
    this.filePath = path.join(options.dir, 'passwords.vault')
    this.backupPath = path.join(options.dir, 'passwords.bak')
    this.tempPath = path.join(options.dir, 'passwords.vault.tmp')
    this.protector = options.protector
    this.now = options.now ?? (() => Date.now())
    this.newId = options.newId ?? (() => randomVaultId())
    this.lastUsedDebounceMs = options.lastUsedDebounceMs ?? LAST_USED_DEBOUNCE_MS
  }

  get isCorrupted(): boolean {
    return this.corrupted
  }

  status(): PasswordVaultStatus {
    return { corrupted: this.corrupted }
  }

  ensureLoaded(): Promise<void> {
    if (this.loaded) {
      return Promise.resolve()
    }
    if (!this.loading) {
      this.loading = this.load()
    }
    return this.loading
  }

  private async load(): Promise<void> {
    let available = false
    try {
      available = await this.protector.available()
    } catch {
      available = false
    }
    if (!available) {
      this.data = freshData()
      this.loaded = true
      return
    }
    const mainExists = fs.existsSync(this.filePath)
    if (mainExists) {
      const text = await this.readText(this.filePath)
      const decoded = await this.decodeFile(text)
      if (decoded) {
        this.data = decoded.data
        this.key = decoded.key
        this.keyBlob = decoded.keyBlob
        this.corrupted = false
        this.loaded = true
        return
      }
      const backupText = await this.readText(this.backupPath)
      const backup = await this.decodeFile(backupText)
      if (backup) {
        this.data = backup.data
        this.key = backup.key
        this.keyBlob = backup.keyBlob
      } else {
        this.data = freshData()
        this.key = null
        this.keyBlob = ''
      }
      this.corrupted = true
      this.loaded = true
      return
    }
    const backupText = await this.readText(this.backupPath)
    const backup = await this.decodeFile(backupText)
    if (backup) {
      this.data = backup.data
      this.key = backup.key
      this.keyBlob = backup.keyBlob
    }
    this.loaded = true
  }

  private async readText(filePath: string): Promise<string> {
    try {
      return await fs.promises.readFile(filePath, 'utf8')
    } catch {
      return ''
    }
  }

  private async decodeFile(text: string): Promise<{ data: PasswordVaultData; key: Buffer; keyBlob: string } | null> {
    const file = parseVaultFile(text)
    if (!file) {
      return null
    }
    const keyBase64 = await this.protector.unprotectKey(file.key)
    if (!keyBase64) {
      return null
    }
    const key = Buffer.from(keyBase64, 'base64')
    if (key.length !== 32) {
      return null
    }
    const data = decryptVaultData(key, file)
    if (!data) {
      return null
    }
    return { data, key, keyBlob: file.key }
  }

  entries(): PasswordEntry[] {
    return this.data.entries.map((entry) => ({ ...entry }))
  }

  blockedSites(): string[] {
    return [...this.data.blockedSites]
  }

  private assertWritable(): void {
    if (this.corrupted) {
      throw new Error(VAULT_CORRUPTED_ERROR)
    }
  }

  private async ensureKey(): Promise<{ key: Buffer; blob: string }> {
    if (this.key && this.keyBlob) {
      return { key: this.key, blob: this.keyBlob }
    }
    const available = await this.protector.available()
    if (!available) {
      throw new Error(VAULT_UNAVAILABLE_ERROR)
    }
    const key = randomVaultKey()
    const blob = await this.protector.protectKey(key.toString('base64'))
    if (!blob) {
      throw new Error(VAULT_UNAVAILABLE_ERROR)
    }
    this.key = key
    this.keyBlob = blob
    return { key, blob }
  }

  private async writeNow(): Promise<void> {
    this.assertWritable()
    const snapshot: PasswordVaultData = {
      entries: this.data.entries.map((entry) => ({ ...entry })),
      blockedSites: [...this.data.blockedSites]
    }
    const { key, blob } = await this.ensureKey()
    const encrypted = encryptVaultData(key, snapshot)
    const payload = formatVaultFile({
      key: blob,
      iv: encrypted.iv,
      tag: encrypted.tag,
      data: encrypted.data
    })
    await fs.promises.mkdir(this.dir, { recursive: true })
    const handle = await fs.promises.open(this.tempPath, 'w', 0o600)
    try {
      await handle.writeFile(payload, 'utf8')
      await handle.sync()
    } finally {
      await handle.close()
    }
    try {
      if (fs.existsSync(this.filePath)) {
        await fs.promises.copyFile(this.filePath, this.backupPath)
      }
      await fs.promises.rename(this.tempPath, this.filePath)
    } catch (error) {
      await fs.promises.unlink(this.tempPath).catch(() => undefined)
      throw error
    }
  }

  private enqueueWrite(): Promise<void> {
    const next = this.writeChain.then(
      () => this.writeNow(),
      () => this.writeNow()
    )
    this.writeChain = next.catch(() => undefined)
    return next
  }

  private async persist(): Promise<void> {
    this.lastUsedDirty = false
    if (this.lastUsedTimer) {
      clearTimeout(this.lastUsedTimer)
      this.lastUsedTimer = null
    }
    await this.enqueueWrite()
  }

  private scheduleLastUsed(): void {
    this.lastUsedDirty = true
    if (this.lastUsedTimer) {
      return
    }
    this.lastUsedTimer = setTimeout(() => {
      this.lastUsedTimer = null
      if (!this.lastUsedDirty || this.corrupted) {
        return
      }
      void this.persist().catch(() => undefined)
    }, this.lastUsedDebounceMs)
  }

  async flush(): Promise<void> {
    if (this.lastUsedDirty) {
      await this.persist()
      return
    }
    await this.writeChain
  }

  async addEntry(input: PasswordSaveInput): Promise<PasswordEntry> {
    await this.ensureLoaded()
    this.assertWritable()
    const duplicate = this.data.entries.find(
      (entry) => entry.site === input.site && entry.username === input.username
    )
    if (duplicate) {
      throw new Error(VAULT_DUPLICATE_ERROR)
    }
    const timestamp = this.now()
    const entry: PasswordEntry = {
      id: this.newId(),
      site: input.site,
      url: input.url,
      username: input.username,
      password: input.password,
      profileId: input.profileId,
      secured: input.secured,
      createdAt: timestamp,
      updatedAt: timestamp,
      lastUsedAt: timestamp
    }
    this.data.entries.push(entry)
    try {
      await this.persist()
    } catch (error) {
      this.data.entries = this.data.entries.filter((item) => item.id !== entry.id)
      throw error
    }
    return { ...entry }
  }

  async updateEntry(id: string, patch: PasswordUpdateInput): Promise<PasswordEntry> {
    await this.ensureLoaded()
    this.assertWritable()
    const entry = this.data.entries.find((item) => item.id === id)
    if (!entry) {
      throw new Error('not-found')
    }
    const nextSite = patch.site ?? entry.site
    const nextUsername = patch.username ?? entry.username
    const conflict = this.data.entries.find(
      (item) => item.id !== id && item.site === nextSite && item.username === nextUsername
    )
    if (conflict) {
      throw new Error(VAULT_DUPLICATE_ERROR)
    }
    const before: PasswordEntry = { ...entry }
    entry.site = nextSite
    entry.url = patch.url ?? entry.url
    entry.username = nextUsername
    if (patch.password !== undefined && patch.password !== '') {
      entry.password = patch.password
    }
    const timestamp = this.now()
    entry.updatedAt = timestamp
    if (!entry.secured && entry.url.startsWith('https://')) {
      entry.secured = true
    }
    if (patch.url !== undefined) {
      entry.secured = entry.url.startsWith('https://')
    }
    try {
      await this.persist()
    } catch (error) {
      Object.assign(entry, before)
      throw error
    }
    return { ...entry }
  }

  async removeEntry(id: string): Promise<boolean> {
    await this.ensureLoaded()
    this.assertWritable()
    const index = this.data.entries.findIndex((entry) => entry.id === id)
    if (index < 0) {
      return false
    }
    const removed = this.data.entries[index]
    this.data.entries.splice(index, 1)
    try {
      await this.persist()
    } catch (error) {
      this.data.entries.splice(index, 0, removed)
      throw error
    }
    return true
  }

  async saveLogin(input: PasswordSaveInput): Promise<PasswordLoginSaveResult> {
    await this.ensureLoaded()
    this.assertWritable()
    const existing = this.data.entries.find(
      (entry) => entry.site === input.site && entry.username === input.username
    )
    if (existing) {
      if (existing.password === input.password) {
        existing.lastUsedAt = this.now()
        this.scheduleLastUsed()
        return { entry: { ...existing }, action: 'unchanged' }
      }
      existing.password = input.password
      existing.url = input.url
      existing.secured = input.secured
      existing.updatedAt = this.now()
      existing.lastUsedAt = existing.updatedAt
      await this.persist()
      return { entry: { ...existing }, action: 'updated' }
    }
    const timestamp = this.now()
    const entry: PasswordEntry = {
      id: this.newId(),
      site: input.site,
      url: input.url,
      username: input.username,
      password: input.password,
      profileId: input.profileId,
      secured: input.secured,
      createdAt: timestamp,
      updatedAt: timestamp,
      lastUsedAt: timestamp
    }
    this.data.entries.push(entry)
    try {
      await this.persist()
    } catch (error) {
      this.data.entries = this.data.entries.filter((item) => item.id !== entry.id)
      throw error
    }
    return { entry: { ...entry }, action: 'added' }
  }

  async importEntries(rows: readonly PasswordImportRow[]): Promise<{ imported: number }> {
    await this.ensureLoaded()
    this.assertWritable()
    let imported = 0
    const timestamp = this.now()
    for (const row of rows) {
      const existing = this.data.entries.find(
        (entry) => entry.site === row.site && entry.username === row.username
      )
      if (existing) {
        existing.password = row.password
        if (row.url) {
          existing.url = row.url
        }
        existing.secured = row.secured || existing.secured
        existing.updatedAt = timestamp
      } else {
        this.data.entries.push({
          id: this.newId(),
          site: row.site,
          url: row.url,
          username: row.username,
          password: row.password,
          profileId: null,
          secured: row.secured,
          createdAt: timestamp,
          updatedAt: timestamp,
          lastUsedAt: timestamp
        })
      }
      imported += 1
    }
    if (imported > 0) {
      await this.persist()
    }
    return { imported }
  }

  async blockSite(site: string): Promise<void> {
    await this.ensureLoaded()
    this.assertWritable()
    if (this.data.blockedSites.includes(site)) {
      return
    }
    this.data.blockedSites.push(site)
    await this.persist()
  }

  recordUsage(id: string): void {
    const entry = this.data.entries.find((item) => item.id === id)
    if (!entry) {
      return
    }
    entry.lastUsedAt = this.now()
    this.scheduleLastUsed()
  }

  isBlocked(site: string): boolean {
    return this.data.blockedSites.includes(site)
  }
}
