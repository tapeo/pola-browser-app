import fs from 'node:fs'

export interface ArcTabNode {
  kind: 'tab'
  title: string
  url: string
}

export interface ArcFolderNode {
  kind: 'folder'
  title: string
  children: ArcNode[]
}

export type ArcNode = ArcTabNode | ArcFolderNode

export interface ArcFavorite {
  title: string
  url: string
}

export interface ArcSpace {
  title: string
  emoji: string | null
  icon: string | null
  profile: string
  pinned: ArcNode[]
  invalidTabs: number
}

export interface ArcSidebar {
  spaces: ArcSpace[]
  favoritesByProfile: Map<string, ArcFavorite[]>
  favoritesInvalidByProfile: Map<string, number>
}

export type ArcSidebarLoad =
  | { status: 'ready'; sidebar: ArcSidebar }
  | { status: 'missing' }
  | { status: 'failed' }

const MAX_FILE_SIZE = 32 * 1024 * 1024
const MAX_DEPTH = 64
const MAX_TABS = 5000
const MAX_TITLE_LENGTH = 300
const FALLBACK_PROFILE = 'Default'
const CODE_NOT_FOUND = 'ENOENT'
const CODE_NOT_DIRECTORY = 'ENOTDIR'

interface ParseCounter {
  total: number
  invalid: number
}

function isRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') {
    return false
  }
  return !Array.isArray(value)
}

function stringField(record: Record<string, unknown>, key: string): string | undefined {
  const value = record[key]
  if (typeof value === 'string') {
    return value
  }
  return undefined
}

function named(text: string | undefined): string | null {
  if (text === undefined) {
    return null
  }
  const trimmed = text.trim()
  if (trimmed.length === 0) {
    return null
  }
  return trimmed.slice(0, MAX_TITLE_LENGTH)
}

export function normalizeArcUrl(raw: string | undefined): string | null {
  if (raw === undefined) {
    return null
  }
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    return null
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return null
  }
  parsed.username = ''
  parsed.password = ''
  return parsed.href
}

function profileName(value: unknown): string {
  if (!isRecord(value)) {
    return FALLBACK_PROFILE
  }
  const custom = value.custom
  if (!isRecord(custom)) {
    return FALLBACK_PROFILE
  }
  let inner = custom
  if (isRecord(custom._0)) {
    inner = custom._0
  }
  const basename = stringField(inner, 'directoryBasename')
  if (basename && basename.length > 0) {
    return basename
  }
  return FALLBACK_PROFILE
}

function containerId(label: string, list: unknown): string | null {
  if (!Array.isArray(list)) {
    return null
  }
  for (let index = 0; index + 1 < list.length; index += 1) {
    const entry = list[index]
    let matches = false
    if (entry === label) {
      matches = true
    } else if (isRecord(entry) && entry[label] !== undefined && entry[label] !== null) {
      matches = true
    }
    if (!matches) {
      continue
    }
    const next = list[index + 1]
    if (typeof next === 'string') {
      return next
    }
  }
  return null
}

function iconFields(space: Record<string, unknown>): { emoji: string | null; icon: string | null } {
  const customInfo = space.customInfo
  if (!isRecord(customInfo)) {
    return { emoji: null, icon: null }
  }
  const iconType = customInfo.iconType
  if (!isRecord(iconType)) {
    return { emoji: null, icon: null }
  }
  return {
    emoji: stringField(iconType, 'emoji_v2') ?? null,
    icon: stringField(iconType, 'icon') ?? null
  }
}

function containerFor(space: Record<string, unknown>): string | null {
  const fromNew = containerId('pinned', space.newContainerIDs)
  if (fromNew !== null) {
    return fromNew
  }
  return containerId('pinned', space.containerIDs)
}

export function parseArcSidebar(raw: unknown): ArcSidebar | null {
  if (!isRecord(raw)) {
    return null
  }
  const sidebarRecord = raw.sidebar
  if (!isRecord(sidebarRecord)) {
    return null
  }
  const containers = sidebarRecord.containers
  if (!Array.isArray(containers)) {
    return null
  }
  let main: Record<string, unknown> | null = null
  for (const entry of containers) {
    if (isRecord(entry) && entry.spaces !== undefined && entry.spaces !== null) {
      main = entry
      break
    }
  }
  if (main === null) {
    return null
  }
  const items = new Map<string, Record<string, unknown>>()
  if (Array.isArray(main.items)) {
    for (const entry of main.items) {
      if (!isRecord(entry)) {
        continue
      }
      const id = stringField(entry, 'id')
      if (id !== undefined) {
        items.set(id, entry)
      }
    }
  }
  const taken = new Set<string>()
  const counter: ParseCounter = { total: 0, invalid: 0 }
  const nodes = (underId: string, depth: number): ArcNode[] => {
    if (depth >= MAX_DEPTH) {
      return []
    }
    const container = items.get(underId)
    if (!container) {
      return []
    }
    const children = container.childrenIds
    if (!Array.isArray(children)) {
      return []
    }
    const result: ArcNode[] = []
    for (const child of children) {
      if (typeof child !== 'string') {
        continue
      }
      if (counter.total >= MAX_TABS) {
        break
      }
      if (taken.has(child)) {
        continue
      }
      taken.add(child)
      const item = items.get(child)
      if (!item) {
        continue
      }
      const data = item.data
      if (!isRecord(data)) {
        continue
      }
      const tab = data.tab
      if (isRecord(tab)) {
        const url = normalizeArcUrl(stringField(tab, 'savedURL'))
        if (url === null) {
          counter.invalid += 1
          continue
        }
        counter.total += 1
        const label = named(stringField(item, 'title'))
        const saved = named(stringField(tab, 'savedTitle'))
        let title = label
        if (title === null) {
          title = saved
        }
        if (title === null) {
          title = new URL(url).hostname
        }
        result.push({ kind: 'tab', title, url })
        continue
      }
      if (data.list !== undefined && data.list !== null) {
        const inside = nodes(child, depth + 1)
        if (inside.length === 0) {
          continue
        }
        const title = named(stringField(item, 'title')) ?? 'Folder'
        result.push({ kind: 'folder', title, children: inside })
      }
    }
    return result
  }
  const spaces: ArcSpace[] = []
  if (Array.isArray(main.spaces)) {
    for (const entry of main.spaces) {
      if (!isRecord(entry)) {
        continue
      }
      const profile = profileName(entry.profile)
      const title = named(stringField(entry, 'title')) ?? 'Space'
      const fields = iconFields(entry)
      const pinnedContainer = containerFor(entry)
      const before = counter.invalid
      let pinned: ArcNode[] = []
      if (pinnedContainer !== null) {
        pinned = nodes(pinnedContainer, 0)
      }
      spaces.push({
        title,
        emoji: fields.emoji,
        icon: fields.icon,
        profile,
        pinned,
        invalidTabs: counter.invalid - before
      })
    }
  }
  const favoritesByProfile = new Map<string, ArcFavorite[]>()
  const favoritesInvalidByProfile = new Map<string, number>()
  const tops = main.topAppsContainerIDs
  if (Array.isArray(tops)) {
    for (let index = 0; index < tops.length; index += 1) {
      const entry = tops[index]
      if (typeof entry === 'string') {
        continue
      }
      const profile = profileName(entry)
      const next = tops[index + 1]
      if (typeof next !== 'string') {
        continue
      }
      const before = counter.invalid
      const found = nodes(next, 0)
      const list = favoritesByProfile.get(profile) ?? []
      for (const node of found) {
        if (node.kind === 'tab') {
          list.push({ title: node.title, url: node.url })
        }
      }
      favoritesByProfile.set(profile, list)
      const invalidAdded = counter.invalid - before
      if (invalidAdded > 0) {
        const current = favoritesInvalidByProfile.get(profile) ?? 0
        favoritesInvalidByProfile.set(profile, current + invalidAdded)
      }
    }
  }
  return { spaces, favoritesByProfile, favoritesInvalidByProfile }
}

function readErrorStatus(error: unknown): ArcSidebarLoad {
  if (error instanceof Error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === CODE_NOT_FOUND || code === CODE_NOT_DIRECTORY) {
      return { status: 'missing' }
    }
  }
  return { status: 'failed' }
}

export function loadArcSidebar(filePath: string): ArcSidebarLoad {
  let stat: fs.Stats
  try {
    stat = fs.statSync(filePath)
  } catch (error) {
    return readErrorStatus(error)
  }
  if (!stat.isFile() || stat.size > MAX_FILE_SIZE) {
    return { status: 'failed' }
  }
  let buffer: Buffer
  try {
    buffer = fs.readFileSync(filePath)
  } catch (error) {
    return readErrorStatus(error)
  }
  let json: unknown
  try {
    json = JSON.parse(buffer.toString('utf8'))
  } catch {
    return { status: 'failed' }
  }
  const sidebar = parseArcSidebar(json)
  if (sidebar === null) {
    return { status: 'failed' }
  }
  return { status: 'ready', sidebar }
}
