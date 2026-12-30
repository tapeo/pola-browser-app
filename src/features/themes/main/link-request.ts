import fs from 'node:fs'
import path from 'node:path'
import { isDeepStrictEqual } from 'node:util'

import { THEME_GALLERY_ORIGIN } from '@/shared/common/theme-links'
import type { ThemeImportConflictMode, ThemeImportResult, ThemeLinkView, ThemeSummary } from '@/shared/common/types'

import { fetchInstallFile } from './link-fetch'
import type { InstallFileResult } from './link-fetch'
import { prepareThemeImport } from './import'
import type { PreparedThemeImport } from './import'
import type { ParsedTheme } from './parse'
import { THEME_ID_PATTERN } from './tokens'

export interface ThemeLinkDeps {
  themesDir: () => string
  reservedIds: () => Set<string>
  builtinSummary: (id: string) => ThemeSummary | null
  userThemeFiles: () => string[]
  summarize: (theme: ParsedTheme) => ThemeSummary
  openSettings: () => void
  notify: () => void
  selectTheme: (id: string) => void
  writeTheme: (prepared: PreparedThemeImport, onConflict: ThemeImportConflictMode) => ThemeImportResult
  fetchInstall?: (id: string, origin: string) => Promise<InstallFileResult>
  origin?: () => string
}

interface PendingLink {
  id: string
  view: ThemeLinkView
  prepared: PreparedThemeImport | null
  installedId: string | null
  builtin: boolean
}

function readJson(filePath: string): unknown {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'))
  } catch {
    return undefined
  }
}

// One theme at a time, kept in memory only: a new link replaces the previous one and a late answer is ignored.
export class ThemeLinkRequests {
  private pending: PendingLink | null = null
  private sequence = 0

  constructor(private readonly deps: ThemeLinkDeps) {}

  view(): ThemeLinkView | null {
    if (!this.pending) {
      return null
    }
    return this.pending.view
  }

  isOpen(): boolean {
    return this.pending !== null
  }

  async open(id: string): Promise<void> {
    if (!THEME_ID_PATTERN.test(id)) {
      return
    }
    this.sequence += 1
    const mine = this.sequence
    this.pending = { id, view: { status: 'loading', id }, prepared: null, installedId: null, builtin: false }
    this.deps.openSettings()
    const builtin = this.deps.builtinSummary(id)
    if (builtin) {
      this.pending = {
        id,
        prepared: null,
        installedId: null,
        builtin: true,
        view: {
          status: 'ready',
          id,
          name: builtin.name,
          author: null,
          builtin: true,
          installed: true,
          conflictFile: null,
          hasCss: builtin.hasCss,
          warnings: [],
          summary: builtin
        }
      }
      this.deps.notify()
      return
    }
    this.deps.notify()
    let origin = THEME_GALLERY_ORIGIN
    if (this.deps.origin) {
      origin = this.deps.origin()
    }
    const fetchInstall = this.deps.fetchInstall ?? fetchInstallFile
    const result = await fetchInstall(id, origin)
    if (mine !== this.sequence) {
      return
    }
    if (!result.ok) {
      this.fail(id, result.kind)
      return
    }
    if (result.file.source === 'builtin' || !result.file.theme) {
      this.fail(id, 'unsupported')
      return
    }
    const prepared = prepareThemeImport(JSON.stringify(result.file.theme), id)
    if (!prepared.ok) {
      this.fail(id, 'unsupported')
      return
    }
    const installedId = this.findIdentical(prepared)
    let conflictFile: string | null = null
    if (installedId === null) {
      conflictFile = this.findConflict(prepared)
    }
    this.pending = {
      id,
      prepared,
      installedId,
      builtin: false,
      view: {
        status: 'ready',
        id,
        name: prepared.name,
        author: result.file.author,
        builtin: false,
        installed: installedId !== null,
        conflictFile,
        hasCss: prepared.hasCss,
        warnings: [...prepared.warnings],
        summary: this.deps.summarize(prepared.theme)
      }
    }
    this.deps.notify()
  }

  apply(onConflict: ThemeImportConflictMode | undefined): ThemeImportResult {
    const pending = this.pending
    if (!pending || pending.view.status !== 'ready') {
      return { status: 'invalid', issues: ['No theme is waiting to be added'] }
    }
    const { view } = pending
    if (pending.installedId !== null && !this.deps.userThemeFiles().includes(`${pending.installedId}.json`)) {
      pending.installedId = null
    }
    if (pending.builtin || pending.installedId !== null) {
      let target = pending.id
      if (pending.installedId !== null) {
        target = pending.installedId
      }
      this.deps.selectTheme(target)
      this.finish()
      return { status: 'added', id: target, name: view.name, fileName: '', replaced: false, warnings: [], hasCss: view.hasCss, supports: [...view.summary.supports] }
    }
    if (!pending.prepared) {
      return { status: 'invalid', issues: ['No theme is waiting to be added'] }
    }
    const result = this.deps.writeTheme(pending.prepared, onConflict ?? 'ask')
    if (result.status === 'conflict') {
      pending.view = { ...view, conflictFile: result.fileName }
      this.deps.notify()
      return result
    }
    if (result.status === 'added') {
      this.finish()
    }
    return result
  }

  cancel(): void {
    if (!this.pending) {
      return
    }
    this.sequence += 1
    this.pending = null
    this.deps.notify()
  }

  private finish(): void {
    this.sequence += 1
    this.pending = null
    this.deps.notify()
  }

  private fail(id: string, kind: 'offline' | 'not-found' | 'unsupported'): void {
    this.pending = { id, view: { status: 'error', id, kind }, prepared: null, installedId: null, builtin: false }
    this.deps.notify()
  }

  // A saved theme with the same content, whatever its file is called, is the theme: nothing to write.
  private findIdentical(prepared: PreparedThemeImport): string | null {
    const dir = this.deps.themesDir()
    for (const fileName of this.deps.userThemeFiles()) {
      const saved = readJson(path.join(dir, fileName))
      if (saved !== undefined && isDeepStrictEqual(saved, prepared.raw)) {
        return fileName.slice(0, -5)
      }
    }
    return null
  }

  private findConflict(prepared: PreparedThemeImport): string | null {
    if (this.deps.reservedIds().has(prepared.baseId)) {
      return null
    }
    const fileName = `${prepared.baseId}.json`
    if (fs.existsSync(path.join(this.deps.themesDir(), fileName))) {
      return fileName
    }
    return null
  }
}
