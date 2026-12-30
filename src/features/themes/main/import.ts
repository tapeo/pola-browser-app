import { t } from '@/shared/main/i18n'
import fs from 'node:fs'
import path from 'node:path'

import type { ThemeImportConflictMode, ThemeImportResult } from '@/shared/common/types'

import { countThemeFiles, ensureThemesDir, uniqueFileName } from './files'
import { parseThemeObject } from './parse'
import type { ParsedTheme } from './parse'
import { supportedSlots } from './resolve'
import { MAX_FILE_BYTES, MAX_THEME_FILES } from './tokens'

export interface PreparedThemeImport {
  raw: Record<string, unknown>
  name: string
  baseId: string
  warnings: string[]
  hasCss: boolean
  theme: ParsedTheme
}

export type ThemeImportPreparation = { ok: false; issues: string[] } | ({ ok: true } & PreparedThemeImport)

function isRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false
  }
  return true
}

export function slugifyThemeName(name: string): string {
  const withoutMarks = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  const hyphens = withoutMarks.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  const trimmed = hyphens.replace(/^-+|-+$/g, '')
  let candidate = trimmed.slice(0, 40).replace(/-+$/g, '')
  if (!candidate) {
    candidate = 'my-theme'
  }
  return candidate
}

function parsePastedJson(text: string): { ok: true; value: unknown } | { ok: false; issues: string[] } {
  try {
    return { ok: true, value: JSON.parse(text) }
  } catch (error) {
    let message = 'unknown error'
    if (error instanceof Error) {
      message = error.message
    }
    return { ok: false, issues: [t('JSON is not valid: {message}', { message })] }
  }
}

// fileId names the file instead of the theme name: the gallery passes its own id, so the same theme always lands in the same file.
export function prepareThemeImport(text: string, fileId?: string): ThemeImportPreparation {
  if (!text.trim()) {
    return { ok: false, issues: [t('Paste a theme JSON first')] }
  }
  if (Buffer.byteLength(text, 'utf8') > MAX_FILE_BYTES) {
    return { ok: false, issues: ['theme is larger than 256 KiB'] }
  }
  const parsed = parsePastedJson(text)
  if (!parsed.ok) {
    return parsed
  }
  if (!isRecord(parsed.value)) {
    return { ok: false, issues: ['theme root must be an object'] }
  }
  let raw: Record<string, unknown> = parsed.value
  if (raw.version === undefined) {
    raw = { version: 1, ...raw }
  }
  let baseId = 'my-theme'
  if (fileId !== undefined) {
    baseId = fileId
  } else if (typeof raw.name === 'string') {
    baseId = slugifyThemeName(raw.name)
  }
  const theme = parseThemeObject(baseId, raw, 'builtin')
  if (theme.status === 'error') {
    return { ok: false, issues: theme.issues }
  }
  return {
    ok: true,
    raw,
    name: theme.name,
    baseId,
    warnings: [...theme.issues],
    hasCss: theme.css.trim() !== '',
    theme
  }
}

function writeImportedFile(dir: string, fileName: string, prepared: PreparedThemeImport, replaced: boolean): ThemeImportResult {
  const filePath = path.join(dir, fileName)
  fs.writeFileSync(filePath, `${JSON.stringify(prepared.raw, null, 2)}\n`, 'utf8')
  return {
    status: 'added',
    id: fileName.slice(0, -5),
    name: prepared.name,
    fileName,
    replaced,
    warnings: [...prepared.warnings],
    hasCss: prepared.hasCss,
    supports: supportedSlots(prepared.theme)
  }
}

function tooManyThemes(): ThemeImportResult {
  return { status: 'invalid', issues: [t('The themes folder already has {count} themes', { count: MAX_THEME_FILES })] }
}

export function writeImportedTheme(
  dir: string,
  prepared: PreparedThemeImport,
  onConflict: ThemeImportConflictMode,
  reservedIds: Set<string>
): ThemeImportResult {
  ensureThemesDir(dir)
  if (reservedIds.has(prepared.baseId)) {
    const fileName = uniqueFileName(dir, prepared.baseId, reservedIds)
    return writeImportedFile(dir, fileName, prepared, false)
  }
  const fileName = `${prepared.baseId}.json`
  const exists = fs.existsSync(path.join(dir, fileName))
  if (exists) {
    if (onConflict === 'ask') {
      return { status: 'conflict', id: prepared.baseId, name: prepared.name, fileName }
    }
    if (onConflict === 'replace') {
      return writeImportedFile(dir, fileName, prepared, true)
    }
    if (countThemeFiles(dir) >= MAX_THEME_FILES) {
      return tooManyThemes()
    }
    const keptName = uniqueFileName(dir, prepared.baseId, reservedIds)
    return writeImportedFile(dir, keptName, prepared, false)
  }
  if (countThemeFiles(dir) >= MAX_THEME_FILES) {
    return tooManyThemes()
  }
  return writeImportedFile(dir, fileName, prepared, false)
}
