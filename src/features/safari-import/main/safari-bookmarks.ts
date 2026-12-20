import fs from 'node:fs'

import { SAFARI_UNREADABLE } from '../shared/messages'
import { parseBinaryPlist, type PlistDict, type PlistValue } from './bplist'

export type SafariNode =
  | { kind: 'folder'; title: string; children: SafariNode[] }
  | { kind: 'bookmark'; title: string; url: string }

export interface SafariBookmarks {
  favorites: SafariNode[]
  menu: SafariNode[]
  others: SafariNode[]
}

export type SafariBookmarksLoad =
  | { status: 'ready'; bookmarks: SafariBookmarks }
  | { status: 'missing' }
  | { status: 'denied' }
  | { status: 'failed' }

export type SafariReadStatus = 'missing' | 'denied' | 'failed'

export class SafariBookmarksError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'SafariBookmarksError'
  }
}

const MAX_DEPTH = 64
const MAX_FILE_SIZE = 64 * 1024 * 1024
const APPLE_PREFIX = 'com.apple.'
const FAVORITES_TITLE = 'BookmarksBar'
const MENU_TITLE = 'BookmarksMenu'
const TYPE_LIST = 'WebBookmarkTypeList'
const TYPE_LEAF = 'WebBookmarkTypeLeaf'
const CODE_NOT_FOUND = 'ENOENT'
const CODE_NOT_DIRECTORY = 'ENOTDIR'
const CODE_EPERM = 'EPERM'
const CODE_EACCES = 'EACCES'

function isDict(value: PlistValue | undefined): value is PlistDict {
  if (value === null || typeof value !== 'object') {
    return false
  }
  if (Array.isArray(value) || value instanceof Date || value instanceof Uint8Array) {
    return false
  }
  return true
}

function stringField(dict: PlistDict, key: string): string | undefined {
  const value = dict[key]
  if (typeof value === 'string') {
    return value
  }
  return undefined
}

function bookmarkFrom(dict: PlistDict): SafariNode {
  let title: string | undefined
  const uri = dict.URIDictionary
  if (isDict(uri)) {
    title = stringField(uri, 'title')
  }
  if (title === undefined) {
    title = stringField(dict, 'Title')
  }
  if (title === undefined) {
    title = ''
  }
  const rawUrl = stringField(dict, 'URLString')
  let url = ''
  if (rawUrl !== undefined) {
    url = rawUrl
  }
  return { kind: 'bookmark', title, url }
}

function parseListItems(children: PlistValue[], depth: number): SafariNode[] {
  if (depth > MAX_DEPTH) {
    throw new SafariBookmarksError(SAFARI_UNREADABLE)
  }
  const nodes: SafariNode[] = []
  for (const child of children) {
    if (!isDict(child)) {
      continue
    }
    const type = stringField(child, 'WebBookmarkType')
    if (type === TYPE_LIST) {
      const title = stringField(child, 'Title') ?? ''
      const rawChildren = child.Children
      let nested: SafariNode[] = []
      if (Array.isArray(rawChildren)) {
        nested = parseListItems(rawChildren, depth + 1)
      }
      nodes.push({ kind: 'folder', title, children: nested })
      continue
    }
    if (type === TYPE_LEAF) {
      nodes.push(bookmarkFrom(child))
    }
  }
  return nodes
}

export function readSafariBookmarks(buffer: Buffer): SafariBookmarks {
  let root: PlistValue
  try {
    root = parseBinaryPlist(buffer)
  } catch {
    throw new SafariBookmarksError(SAFARI_UNREADABLE)
  }
  if (!isDict(root)) {
    throw new SafariBookmarksError(SAFARI_UNREADABLE)
  }
  const children = root.Children
  if (!Array.isArray(children)) {
    throw new SafariBookmarksError(SAFARI_UNREADABLE)
  }
  const favorites: SafariNode[] = []
  const menu: SafariNode[] = []
  const others: SafariNode[] = []
  for (const child of children) {
    if (!isDict(child)) {
      continue
    }
    const type = stringField(child, 'WebBookmarkType')
    const title = stringField(child, 'Title') ?? ''
    if (type === TYPE_LIST) {
      const rawChildren = child.Children
      let items: SafariNode[] = []
      if (Array.isArray(rawChildren)) {
        items = parseListItems(rawChildren, 1)
      }
      if (title === FAVORITES_TITLE) {
        favorites.push(...items)
        continue
      }
      if (title === MENU_TITLE) {
        menu.push(...items)
        continue
      }
      if (title.startsWith(APPLE_PREFIX)) {
        continue
      }
      others.push({ kind: 'folder', title, children: items })
      continue
    }
    if (type === TYPE_LEAF) {
      others.push(bookmarkFrom(child))
    }
  }
  return { favorites, menu, others }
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

export function classifyReadError(error: unknown): SafariReadStatus {
  const code = errorCode(error)
  if (code === CODE_NOT_FOUND || code === CODE_NOT_DIRECTORY) {
    return 'missing'
  }
  if (code === CODE_EPERM || code === CODE_EACCES) {
    return 'denied'
  }
  return 'failed'
}

export async function loadSafariBookmarks(file: string): Promise<SafariBookmarksLoad> {
  let stats: fs.Stats
  try {
    stats = await fs.promises.stat(file)
  } catch (error) {
    return { status: classifyReadError(error) }
  }
  if (!stats.isFile()) {
    return { status: 'missing' }
  }
  if (stats.size > MAX_FILE_SIZE) {
    return { status: 'failed' }
  }
  let buffer: Buffer
  try {
    buffer = await fs.promises.readFile(file)
  } catch (error) {
    return { status: classifyReadError(error) }
  }
  try {
    return { status: 'ready', bookmarks: readSafariBookmarks(buffer) }
  } catch (error) {
    if (error instanceof SafariBookmarksError) {
      return { status: 'failed' }
    }
    throw error
  }
}
