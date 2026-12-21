import fs from 'node:fs'
import { z } from 'zod'

import { isDeniedError } from '@/shared/main/fs-errors'

import { decodeMozLz4 } from './mozlz4'

export const READ_ERROR = 'Could not read the Zen session file. Try again in a few seconds.'
export const FORMAT_ERROR = 'The Zen session file has a format Pola does not recognize.'

export class ZenSessionError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ZenSessionError'
  }
}

export class ZenAccessError extends Error {
  constructor() {
    super(READ_ERROR)
    this.name = 'ZenAccessError'
  }
}

export interface ZenEntry {
  url?: string
  title?: string
}

export interface ZenTab {
  entries: ZenEntry[]
  index?: number
  pinned: boolean
  groupId: string | null
  workspaceId: string | null
  essential: boolean
  empty: boolean
  image: string | null
  lastAccessed: number | null
}

export interface ZenFolder {
  id: string
  name: string
  collapsed: boolean
  parentId: string | null
  workspaceId: string | null
}

export interface ZenSpace {
  uuid: string
  name: string
  icon: string
}

export interface ZenSession {
  tabs: ZenTab[]
  folders: ZenFolder[]
  spaces: ZenSpace[]
  invalidTabs: number
  invalidFolders: number
}

const entrySchema = z.looseObject({
  url: z.string().optional(),
  title: z.string().optional()
})

const tabSchema = z.looseObject({
  entries: z.array(entrySchema).optional(),
  index: z.number().optional(),
  pinned: z.boolean().optional(),
  groupId: z.string().nullable().optional(),
  zenWorkspace: z.string().nullable().optional(),
  zenEssential: z.boolean().optional(),
  zenIsEmpty: z.boolean().optional(),
  image: z.string().nullable().optional(),
  lastAccessed: z.number().optional()
})

const folderSchema = z.looseObject({
  id: z.string(),
  name: z.string(),
  collapsed: z.boolean().optional(),
  parentId: z.string().nullable().optional(),
  workspaceId: z.string().nullable().optional()
})

const spaceSchema = z.looseObject({
  uuid: z.string(),
  name: z.string(),
  icon: z.string().nullable().optional()
})

function sessionContainer(raw: unknown): Record<string, unknown> {
  if (!raw || typeof raw !== 'object') {
    throw new ZenSessionError(FORMAT_ERROR)
  }
  const record = raw as Record<string, unknown>
  if (!Array.isArray(record.windows)) {
    return record
  }
  for (const item of record.windows) {
    if (!item || typeof item !== 'object') {
      continue
    }
    const windowRecord = item as Record<string, unknown>
    if (Array.isArray(windowRecord.spaces) && windowRecord.spaces.length > 0) {
      return windowRecord
    }
  }
  throw new ZenSessionError(FORMAT_ERROR)
}

export function parseZenSession(raw: unknown): ZenSession {
  const container = sessionContainer(raw)
  if (!Array.isArray(container.tabs) || !Array.isArray(container.folders) || !Array.isArray(container.spaces)) {
    throw new ZenSessionError(FORMAT_ERROR)
  }
  const tabs: ZenTab[] = []
  let invalidTabs = 0
  for (const item of container.tabs) {
    const parsed = tabSchema.safeParse(item)
    if (!parsed.success) {
      invalidTabs += 1
      continue
    }
    const data = parsed.data
    const entries: ZenEntry[] = []
    if (data.entries) {
      for (const entry of data.entries) {
        entries.push({ url: entry.url, title: entry.title })
      }
    }
    let pinned = false
    if (data.pinned) {
      pinned = true
    }
    let essential = false
    if (data.zenEssential) {
      essential = true
    }
    let empty = false
    if (data.zenIsEmpty) {
      empty = true
    }
    tabs.push({
      entries,
      index: data.index,
      pinned,
      groupId: data.groupId ?? null,
      workspaceId: data.zenWorkspace ?? null,
      essential,
      empty,
      image: data.image ?? null,
      lastAccessed: data.lastAccessed ?? null
    })
  }
  const folders: ZenFolder[] = []
  let invalidFolders = 0
  for (const item of container.folders) {
    const parsed = folderSchema.safeParse(item)
    if (!parsed.success) {
      invalidFolders += 1
      continue
    }
    const data = parsed.data
    folders.push({
      id: data.id,
      name: data.name,
      collapsed: data.collapsed === true,
      parentId: data.parentId ?? null,
      workspaceId: data.workspaceId ?? null
    })
  }
  const spaces: ZenSpace[] = []
  for (const item of container.spaces) {
    const parsed = spaceSchema.safeParse(item)
    if (!parsed.success) {
      continue
    }
    const data = parsed.data
    spaces.push({ uuid: data.uuid, name: data.name, icon: data.icon ?? '' })
  }
  return { tabs, folders, spaces, invalidTabs, invalidFolders }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms)
  })
}

export async function loadZenSession(filePath: string): Promise<ZenSession> {
  let retried = false
  while (true) {
    let buffer: Buffer
    try {
      buffer = await fs.promises.readFile(filePath)
    } catch (error) {
      if (isDeniedError(error)) {
        throw new ZenAccessError()
      }
      if (!retried) {
        retried = true
        await delay(300)
        continue
      }
      throw new ZenSessionError(READ_ERROR)
    }
    let decoded: Buffer
    try {
      decoded = decodeMozLz4(buffer)
    } catch {
      if (!retried) {
        retried = true
        await delay(300)
        continue
      }
      throw new ZenSessionError(READ_ERROR)
    }
    let json: unknown
    try {
      json = JSON.parse(decoded.toString('utf8'))
    } catch {
      throw new ZenSessionError(FORMAT_ERROR)
    }
    return parseZenSession(json)
  }
}
