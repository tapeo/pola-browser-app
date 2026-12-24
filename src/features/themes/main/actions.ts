import { t } from '@/shared/main/i18n'
import fs from 'node:fs'
import path from 'node:path'

import { shell } from 'electron'

import type { ThemeSummary } from '@/shared/common/types'

import { buildTemplate, serializeTheme } from './builtins'
import { ensureThemesDir, uniqueFileName } from './files'
import type { ParsedTheme } from './parse'

export interface CreatedThemeFile {
  id: string
  filePath: string
}

function writeThemeFile(dir: string, fileName: string, content: string): string {
  ensureThemesDir(dir)
  const filePath = path.join(dir, fileName)
  fs.writeFileSync(filePath, content, 'utf8')
  return filePath
}

export function createThemeFile(dir: string): CreatedThemeFile {
  const fileName = uniqueFileName(dir, 'my-theme')
  const filePath = writeThemeFile(dir, fileName, serializeTheme(buildTemplate('My theme')))
  return { id: fileName.slice(0, -5), filePath }
}

export function duplicateThemeFile(dir: string, source: ParsedTheme): CreatedThemeFile {
  const fileName = uniqueFileName(dir, `${source.id}-copy`)
  const copy: ParsedTheme = {
    ...source,
    id: fileName.slice(0, -5),
    name: `${source.name} copy`,
    issues: [],
    status: 'ok'
  }
  const filePath = writeThemeFile(dir, fileName, serializeTheme(copy))
  return { id: fileName.slice(0, -5), filePath }
}

export async function trashThemeFile(dir: string, fileName: string): Promise<void> {
  const filePath = path.join(dir, fileName)
  if (!fs.existsSync(filePath)) {
    return
  }
  if (process.env.POLA_E2E === '1') {
    fs.rmSync(filePath)
    return
  }
  await shell.trashItem(filePath)
}

export function openCreatedFile(filePath: string): void {
  if (process.env.POLA_E2E === '1') {
    return
  }
  void shell.openPath(filePath)
}

export function openUserThemeFile(dir: string, summary: ThemeSummary): void {
  if (summary.source !== 'user' || summary.fileName === undefined) {
    throw new Error(t('Only user themes have a file'))
  }
  void shell.openPath(path.join(dir, summary.fileName))
}

export function openThemesFolder(dir: string): void {
  ensureThemesDir(dir)
  void shell.openPath(dir)
}
