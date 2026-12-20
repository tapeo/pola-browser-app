import fs from 'node:fs'

import { CHROME_UNREADABLE } from '../shared/messages'

export type ChromeNode =
  | { kind: 'folder'; title: string; children: ChromeNode[] }
  | { kind: 'bookmark'; title: string; url: string }

export interface ChromeRootFolder {
  title: string
  children: ChromeNode[]
}

export interface ChromeBookmarks {
  bookmarkBar: ChromeNode[]
  other: ChromeRootFolder | null
  synced: ChromeRootFolder | null
}

export type ChromeBookmarksLoad =
  | { status: 'ready'; bookmarks: ChromeBookmarks }
  | { status: 'missing' }
  | { status: 'failed' }

export class ChromeBookmarksError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ChromeBookmarksError'
  }
}

const MAX_FILE_SIZE = 32 * 1024 * 1024
const MAX_DEPTH = 64
const MAX_TITLE_LENGTH = 300
const CODE_NOT_FOUND = 'ENOENT'
const CODE_NOT_DIRECTORY = 'ENOTDIR'

function isRecord(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== 'object') {
    return false
  }
  return !Array.isArray(value)
}

function errorCode(error: unknown): string {
  if (error === null || typeof error !== 'object') {
    return ''
  }
  const code = (error as { code?: unknown }).code
  if (typeof code === 'string') {
    return code
  }
  return ''
}

function titleOf(value: unknown): string {
  if (typeof value !== 'string') {
    return ''
  }
  return value.trim().slice(0, MAX_TITLE_LENGTH)
}

export function normalizeChromeUrl(raw: string | undefined): string | null {
  if (raw === undefined) {
    return null
  }
  const trimmed = raw.trim()
  if (trimmed.length === 0) {
    return null
  }
  let parsed: URL
  try {
    parsed = new URL(trimmed)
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

function parseChildren(raw: unknown[], depth: number): ChromeNode[] {
  if (depth > MAX_DEPTH) {
    throw new ChromeBookmarksError(CHROME_UNREADABLE)
  }
  const nodes: ChromeNode[] = []
  for (const child of raw) {
    if (!isRecord(child)) {
      continue
    }
    const type = child.type
    if (type === 'url') {
      const url = child.url
      if (typeof url !== 'string') {
        continue
      }
      nodes.push({ kind: 'bookmark', title: titleOf(child.name), url })
      continue
    }
    if (type === 'folder') {
      const children = child.children
      if (!Array.isArray(children)) {
        continue
      }
      nodes.push({
        kind: 'folder',
        title: titleOf(child.name),
        children: parseChildren(children, depth + 1)
      })
    }
  }
  return nodes
}

function rootChildren(value: unknown): ChromeNode[] | null {
  if (!isRecord(value)) {
    return null
  }
  if (value.type !== 'folder' || !Array.isArray(value.children)) {
    return null
  }
  return parseChildren(value.children, 1)
}

function optionalRoot(value: unknown): ChromeRootFolder | null {
  if (!isRecord(value)) {
    return null
  }
  if (value.type !== 'folder' || !Array.isArray(value.children)) {
    return null
  }
  return { title: titleOf(value.name), children: parseChildren(value.children, 1) }
}

export function parseChromeBookmarks(raw: unknown): ChromeBookmarks {
  if (!isRecord(raw)) {
    throw new ChromeBookmarksError(CHROME_UNREADABLE)
  }
  const roots = raw.roots
  if (!isRecord(roots)) {
    throw new ChromeBookmarksError(CHROME_UNREADABLE)
  }
  const bookmarkBar = rootChildren(roots.bookmark_bar) ?? []
  const other = optionalRoot(roots.other)
  const synced = optionalRoot(roots.synced)
  return { bookmarkBar, other, synced }
}

export function loadChromeBookmarks(file: string): ChromeBookmarksLoad {
  let stat: fs.Stats
  try {
    stat = fs.statSync(file)
  } catch (error) {
    const code = errorCode(error)
    if (code === CODE_NOT_FOUND || code === CODE_NOT_DIRECTORY) {
      return { status: 'missing' }
    }
    return { status: 'failed' }
  }
  if (!stat.isFile()) {
    return { status: 'missing' }
  }
  if (stat.size > MAX_FILE_SIZE) {
    return { status: 'failed' }
  }
  let text: string
  try {
    text = fs.readFileSync(file, 'utf8')
  } catch {
    return { status: 'failed' }
  }
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return { status: 'failed' }
  }
  try {
    return { status: 'ready', bookmarks: parseChromeBookmarks(raw) }
  } catch (error) {
    if (error instanceof ChromeBookmarksError) {
      return { status: 'failed' }
    }
    throw error
  }
}
