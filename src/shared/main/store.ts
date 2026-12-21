import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { renameSyncWithRetry, renameWithRetry } from '@/shared/main/fs-atomic'

export interface SliceDef<T> {
  version: number
  schema: z.ZodType<T>
  createDefault: () => T
  migrate?: (version: number, data: unknown) => unknown
  persistent?: boolean
  project?: (data: T) => T
}

export interface SliceRegistration {
  name: string
  version: number
  schema: z.ZodType<unknown>
  migrate?: (version: number, data: unknown) => unknown
}

export interface SliceHandle<T> {
  get(): T
  set(next: T): void
  update(mutate: (draft: T) => void): void
  subscribe(listener: () => void): () => void
}

interface SliceEntry {
  def: SliceDef<unknown>
  data: unknown
  listeners: Set<() => void>
}

interface StateFile {
  version: number
  slices: Record<string, { v: number; data: unknown }>
}

const FILE_VERSION = 1

export interface StoreOptions {
  dir: string
  fileName?: string
  saveDelayMs?: number
}

export class Store {
  private entries = new Map<string, SliceEntry>()
  private filePath: string
  private backupPath: string
  private tempPath: string
  private saveDelayMs: number
  private saveTimer: ReturnType<typeof setTimeout> | null = null
  private changeListeners = new Set<(name: string) => void>()
  private restored = new Set<string>()
  private dirty = false
  private validFile = false
  private generation = 0
  private flushing = false
  private asyncTempPath: string
  loaded = false

  constructor(options: StoreOptions) {
    const fileName = options.fileName ?? 'state.json'
    this.filePath = path.join(options.dir, fileName)
    this.backupPath = path.join(options.dir, fileName.replace(/\.json$/, '.bak.json'))
    this.tempPath = path.join(options.dir, `${fileName}.tmp`)
    this.asyncTempPath = path.join(options.dir, `${fileName}.tmp.async`)
    this.saveDelayMs = options.saveDelayMs ?? 500
    fs.mkdirSync(options.dir, { recursive: true })
  }

  register<T>(name: string, def: SliceDef<T>): SliceHandle<T> {
    if (this.entries.has(name)) {
      throw new Error(`Slice already registered: ${name}`)
    }
    const entry: SliceEntry = {
      def: def as unknown as SliceDef<unknown>,
      data: def.createDefault(),
      listeners: new Set()
    }
    this.entries.set(name, entry)
    return {
      get: () => entry.data as T,
      set: (next: T) => this.setSlice(name, next),
      update: (mutate: (draft: T) => void) => this.updateSlice(name, mutate),
      subscribe: (listener: () => void) => {
        entry.listeners.add(listener)
        return () => {
          entry.listeners.delete(listener)
        }
      }
    }
  }

  getEntry(name: string): SliceEntry | undefined {
    return this.entries.get(name)
  }

  listSlices(): SliceRegistration[] {
    const result: SliceRegistration[] = []
    for (const [name, entry] of this.entries) {
      result.push({
        name,
        version: entry.def.version,
        schema: entry.def.schema,
        migrate: entry.def.migrate
      })
    }
    return result
  }

  readSlice(name: string): { version: number; data: unknown } | undefined {
    const entry = this.entries.get(name)
    if (!entry) {
      return undefined
    }
    let projected: unknown = entry.data
    if (entry.def.project) {
      projected = entry.def.project(entry.data)
    }
    return { version: entry.def.version, data: structuredClone(projected) }
  }

  isRestored(name: string): boolean {
    return this.restored.has(name)
  }

  private projected(entry: SliceEntry, data: unknown): string | null {
    if (!entry.def.project) {
      return null
    }
    return JSON.stringify(entry.def.project(data)) ?? ''
  }

  private setSlice(name: string, next: unknown): void {
    const entry = this.entries.get(name)
    if (!entry) {
      throw new Error(`Unknown slice: ${name}`)
    }
    const before = this.projected(entry, entry.data)
    entry.data = next
    const after = this.projected(entry, entry.data)
    if (before !== null && before === after) {
      return
    }
    this.markChanged(name)
  }

  private updateSlice<T>(name: string, mutate: (draft: T) => void): void {
    const entry = this.entries.get(name)
    if (!entry) {
      throw new Error(`Unknown slice: ${name}`)
    }
    const before = this.projected(entry, entry.data)
    mutate(entry.data as T)
    const after = this.projected(entry, entry.data)
    if (before !== null && before === after) {
      return
    }
    this.markChanged(name)
  }

  private markChanged(name: string): void {
    const entry = this.entries.get(name)
    if (!entry) {
      return
    }
    this.generation += 1
    for (const listener of [...entry.listeners]) {
      listener()
    }
    for (const listener of [...this.changeListeners]) {
      listener(name)
    }
    this.scheduleSave()
  }

  onChange(listener: (name: string) => void): () => void {
    this.changeListeners.add(listener)
    return () => {
      this.changeListeners.delete(listener)
    }
  }

  load(): void {
    if (this.loaded) {
      return
    }
    let parsed = this.readStateFile(this.filePath)
    if (parsed) {
      this.validFile = true
    } else {
      parsed = this.readStateFile(this.backupPath)
    }
    for (const [name, entry] of this.entries) {
      let value: unknown = undefined
      let found = false
      if (entry.def.persistent !== false && parsed && parsed.slices[name]) {
        const raw = parsed.slices[name]
        try {
          let candidate = raw.data
          if (raw.v !== entry.def.version && entry.def.migrate) {
            candidate = entry.def.migrate(raw.v, candidate)
          }
          const result = entry.def.schema.safeParse(candidate)
          if (result.success) {
            value = result.data
            found = true
          }
        } catch {
          found = false
        }
      }
      if (found) {
        entry.data = value
        this.restored.add(name)
      } else {
        entry.data = entry.def.createDefault()
      }
      for (const listener of [...entry.listeners]) {
        listener()
      }
    }
    this.loaded = true
  }

  private readStateFile(filePath: string): StateFile | null {
    try {
      if (!fs.existsSync(filePath)) {
        return null
      }
      const text = fs.readFileSync(filePath, 'utf8')
      const json = JSON.parse(text) as StateFile
      if (!json || typeof json !== 'object' || !json.slices || typeof json.slices !== 'object') {
        return null
      }
      return json
    } catch {
      return null
    }
  }

  private scheduleSave(): void {
    if (!this.loaded) {
      return
    }
    this.dirty = true
    if (this.saveTimer) {
      clearTimeout(this.saveTimer)
    }
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null
      void this.flushAsync()
    }, this.saveDelayMs)
  }

  private async flushAsync(): Promise<void> {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer)
      this.saveTimer = null
    }
    if (!this.loaded) {
      return
    }
    if (!this.dirty) {
      this.dirty = false
      return
    }
    if (this.flushing) {
      this.scheduleSave()
      return
    }
    this.flushing = true
    const generation = this.generation
    try {
      const payload = this.serialize()
      this.dirty = false
      await fs.promises.writeFile(this.asyncTempPath, payload, 'utf8')
      if (this.validFile && fs.existsSync(this.filePath)) {
        await fs.promises.copyFile(this.filePath, this.backupPath).catch(() => undefined)
      } else if (!this.validFile && fs.existsSync(this.filePath) && this.readStateFile(this.filePath)) {
        await fs.promises.copyFile(this.filePath, this.backupPath).catch(() => undefined)
      }
      if (generation !== this.generation) {
        this.dirty = true
        await fs.promises.unlink(this.asyncTempPath).catch(() => undefined)
        return
      }
      await renameWithRetry(this.asyncTempPath, this.filePath)
      this.validFile = true
      if (generation !== this.generation) {
        this.dirty = true
      }
    } catch (error) {
      console.error('[pola] failed to save state', error)
      this.dirty = true
    } finally {
      this.flushing = false
      if (this.dirty) {
        this.scheduleSave()
      }
    }
  }

  serialize(): string {
    const slices: StateFile['slices'] = {}
    for (const [name, entry] of this.entries) {
      if (entry.def.persistent === false) {
        continue
      }
      let data: unknown = entry.data
      if (entry.def.project) {
        data = entry.def.project(entry.data)
      }
      slices[name] = { v: entry.def.version, data }
    }
    const file: StateFile = { version: FILE_VERSION, slices }
    return JSON.stringify(file)
  }

  flush(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer)
      this.saveTimer = null
    }
    if (!this.loaded) {
      return
    }
    if (!this.dirty) {
      this.dirty = false
      return
    }
    try {
      const payload = this.serialize()
      fs.writeFileSync(this.tempPath, payload, 'utf8')
      if (fs.existsSync(this.filePath) && (this.validFile || this.readStateFile(this.filePath))) {
        fs.copyFileSync(this.filePath, this.backupPath)
      }
      renameSyncWithRetry(this.tempPath, this.filePath)
      this.dirty = false
      this.validFile = true
      this.generation += 1
    } catch (error) {
      console.error('[pola] failed to save state', error)
    }
  }

  hasPendingSave(): boolean {
    return this.dirty
  }
}
