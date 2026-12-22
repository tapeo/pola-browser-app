import { z } from 'zod'
import type { DownloadPrompt, Settings } from './types'
import type { LanguageSetting } from './i18n'

export const downloadPromptSchema = z.enum(['confirm', 'saveAs', 'never'])
export const languageSettingSchema: z.ZodType<LanguageSetting> = z.enum(['system', 'en', 'it', 'fr', 'de', 'es'])

export const settingsSchema: z.ZodType<Settings> = z.object({
  language: languageSettingSchema,
  searchEngine: z.string(),
  customSearchUrl: z.string(),
  downloadDir: z.string(),
  downloadPrompt: downloadPromptSchema,
  sidebarWidth: z.number(),
  sidebarVisible: z.boolean(),
  suggestionsEnabled: z.boolean(),
  statisticsEnabled: z.boolean(),
  historyEnabled: z.boolean(),
  linkPreviewAuto: z.boolean()
})

interface StoredSettingsV1 {
  askDownloadLocation?: boolean
  [key: string]: unknown
}

export function migrateSettingsSlice(version: number, data: unknown): unknown {
  let current = data
  let currentVersion = version
  if (currentVersion === 1) {
    const stored = current as StoredSettingsV1
    const { askDownloadLocation, ...rest } = stored
    let downloadPrompt: DownloadPrompt = 'confirm'
    if (askDownloadLocation === true) {
      downloadPrompt = 'saveAs'
    }
    current = { ...rest, downloadPrompt }
    currentVersion = 2
  }
  if (currentVersion < 3 && current && typeof current === 'object') {
    const record = current as Record<string, unknown>
    current = { ...record, suggestionsEnabled: record.suggestionsEnabled ?? true }
    currentVersion = 3
  }
  if (currentVersion < 4 && current && typeof current === 'object') {
    const record = current as Record<string, unknown>
    current = { ...record, statisticsEnabled: record.statisticsEnabled ?? true }
    currentVersion = 4
  }
  if (currentVersion < 5 && current && typeof current === 'object') {
    const record = current as Record<string, unknown>
    current = { ...record, historyEnabled: record.historyEnabled ?? true }
    currentVersion = 5
  }
  if (currentVersion < 6 && current && typeof current === 'object') {
    const record = current as Record<string, unknown>
    current = { ...record, sidebarVisible: record.sidebarVisible ?? true }
    currentVersion = 6
  }
  if (currentVersion < 7 && current && typeof current === 'object') {
    const record = current as Record<string, unknown>
    current = { ...record, language: record.language ?? 'system' }
    currentVersion = 7
  }
  if (currentVersion < 8 && current && typeof current === 'object') {
    const record = current as Record<string, unknown>
    current = { ...record, linkPreviewAuto: record.linkPreviewAuto ?? true }
  }
  return current
}
