import fs from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import type { ExtensionProfileState } from '@/shared/common/types'

export const extensionSourceSchema = z.enum(['store', 'folder'])

export type ExtensionSource = z.infer<typeof extensionSourceSchema>

export const extensionItemSchema = z.object({
  id: z.string(),
  source: extensionSourceSchema,
  path: z.string(),
  name: z.string(),
  disabledIn: z.array(z.string())
})

export const extensionsSchema = z.object({
  items: z.array(extensionItemSchema)
})

export type ExtensionItem = z.infer<typeof extensionItemSchema>

export interface ExtensionsSlice {
  items: ExtensionItem[]
}

export function findItem(items: ExtensionItem[], id: string): ExtensionItem | undefined {
  return items.find((item) => item.id === id)
}

export function isEnabledIn(item: ExtensionItem, profileId: string): boolean {
  return !item.disabledIn.includes(profileId)
}

export function extensionProfileState(
  disabledIn: string[],
  profileId: string,
  loaded: boolean,
  setupDone: boolean
): ExtensionProfileState {
  if (disabledIn.includes(profileId)) {
    return 'off'
  }
  if (loaded) {
    return 'on'
  }
  if (!setupDone) {
    return 'on'
  }
  return 'error'
}

export function removeProfileFromItems(items: ExtensionItem[], profileId: string): void {
  for (const item of items) {
    item.disabledIn = item.disabledIn.filter((id) => id !== profileId)
  }
}

export interface ManifestInfo {
  version: string
  optionsPage: string | null
}

const manifestCache = new Map<string, { mtimeMs: number; ctimeMs: number; size: number; info: ManifestInfo }>()

export function readManifestInfo(extensionPath: string): ManifestInfo {
  const file = path.join(extensionPath, 'manifest.json')
  let stat: fs.Stats
  try {
    stat = fs.statSync(file)
  } catch {
    return { version: '', optionsPage: null }
  }
  const cached = manifestCache.get(extensionPath)
  if (
    cached &&
    cached.mtimeMs === stat.mtimeMs &&
    cached.ctimeMs === stat.ctimeMs &&
    cached.size === stat.size
  ) {
    return cached.info
  }
  let version = ''
  let optionsPage: string | null = null
  try {
    const manifest = JSON.parse(fs.readFileSync(file, 'utf8')) as {
      version?: unknown
      options_page?: unknown
      options_ui?: { page?: unknown }
    }
    if (typeof manifest.version === 'string') {
      version = manifest.version
    }
    let page: unknown = manifest.options_ui?.page
    if (typeof page !== 'string' || page.trim() === '') {
      page = manifest.options_page
    }
    if (typeof page === 'string' && page.trim() !== '') {
      optionsPage = page.trim()
    }
  } catch {
    // invalid manifest: keep defaults
  }
  const info: ManifestInfo = { version, optionsPage }
  manifestCache.set(extensionPath, { mtimeMs: stat.mtimeMs, ctimeMs: stat.ctimeMs, size: stat.size, info })
  return info
}

function pickIconValue(value: unknown): string | null {
  if (typeof value === 'string') {
    return value
  }
  if (!value || typeof value !== 'object') {
    return null
  }
  const entries = Object.entries(value as Record<string, unknown>)
  let best: { distance: number; path: string } | null = null
  for (const [size, candidate] of entries) {
    if (typeof candidate !== 'string' || candidate.trim() === '') {
      continue
    }
    const numeric = Number.parseInt(size, 10)
    let distance = Number.MAX_SAFE_INTEGER
    if (Number.isFinite(numeric)) {
      distance = Math.abs(numeric - 32)
    }
    if (!best || distance < best.distance) {
      best = { distance, path: candidate }
    }
  }
  if (!best) {
    return null
  }
  return best.path
}

export function readManifestIcon(extensionPath: string): string | null {
  const file = path.join(extensionPath, 'manifest.json')
  let manifest: Record<string, unknown>
  try {
    manifest = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
  } catch {
    return null
  }
  const candidates: string[] = []
  for (const key of ['action', 'browser_action', 'page_action']) {
    const section = manifest[key]
    if (section && typeof section === 'object') {
      const icon = pickIconValue((section as Record<string, unknown>).default_icon)
      if (icon) {
        candidates.push(icon)
      }
    }
  }
  const icons = pickIconValue(manifest.icons)
  if (icons) {
    candidates.push(icons)
  }
  const root = path.resolve(extensionPath)
  for (const candidate of candidates) {
    const resolved = path.resolve(root, candidate)
    if (!resolved.startsWith(root + path.sep)) {
      continue
    }
    try {
      if (fs.statSync(resolved).isFile()) {
        return resolved
      }
    } catch {
      continue
    }
  }
  return null
}

export function readManifestVersion(extensionPath: string): string {
  return readManifestInfo(extensionPath).version
}

export function readManifestOptionsPage(extensionPath: string): string | null {
  return readManifestInfo(extensionPath).optionsPage
}

export function extensionOptionsUrl(extensionId: string, page: string): string | null {
  let url: URL
  try {
    url = new URL(page, `chrome-extension://${extensionId}/`)
  } catch {
    return null
  }
  if (url.protocol !== 'chrome-extension:' || url.hostname !== extensionId) {
    return null
  }
  return url.toString()
}
