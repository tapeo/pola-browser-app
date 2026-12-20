import fs from 'node:fs'
import path from 'node:path'
import { spawnSync } from 'node:child_process'

const KEYCHAIN_GROUPS_BLOCK = /<key>\s*keychain-access-groups\s*<\/key>\s*<array>([\s\S]*?)<\/array>/
const BROWSER_PASSKEY_BLOCK =
  /<key>\s*com\.apple\.developer\.web-browser\.public-key-credential\s*<\/key>\s*<true\s*\/>/

export interface SignedEntitlements {
  keychainAccessGroup: string | null
  browserPasskey: boolean
}

export function parseKeychainAccessGroup(entitlementsXml: string): string | null {
  const block = KEYCHAIN_GROUPS_BLOCK.exec(entitlementsXml)
  if (!block) {
    return null
  }
  const groups: string[] = []
  for (const match of block[1].matchAll(/<string>([^<]*)<\/string>/g)) {
    groups.push(match[1].trim())
  }
  const group = groups.find((value) => value.endsWith('.webauthn'))
  return group ?? null
}

export function parseBrowserPasskey(entitlementsXml: string): boolean {
  return BROWSER_PASSKEY_BLOCK.test(entitlementsXml)
}

export function parseEntitlements(entitlementsXml: string): SignedEntitlements {
  return {
    keychainAccessGroup: parseKeychainAccessGroup(entitlementsXml),
    browserPasskey: parseBrowserPasskey(entitlementsXml)
  }
}

interface EntitlementsCache {
  execPath: string
  mtimeMs: number
  size: number
  entitlements: SignedEntitlements
}

function executableStat(execPath: string): { mtimeMs: number; size: number } | null {
  try {
    const stat = fs.statSync(execPath)
    return { mtimeMs: stat.mtimeMs, size: stat.size }
  } catch {
    return null
  }
}

function readCachedEntitlements(cachePath: string, execPath: string, stat: { mtimeMs: number; size: number }): SignedEntitlements | null {
  try {
    const parsed = JSON.parse(fs.readFileSync(cachePath, 'utf8')) as Partial<EntitlementsCache>
    if (
      parsed.execPath === execPath &&
      parsed.mtimeMs === stat.mtimeMs &&
      parsed.size === stat.size &&
      parsed.entitlements
    ) {
      return parsed.entitlements
    }
  } catch {
    // missing or unreadable cache
  }
  return null
}

function writeCachedEntitlements(
  cachePath: string,
  execPath: string,
  stat: { mtimeMs: number; size: number },
  entitlements: SignedEntitlements
): void {
  try {
    fs.mkdirSync(path.dirname(cachePath), { recursive: true })
    const payload: EntitlementsCache = { execPath, mtimeMs: stat.mtimeMs, size: stat.size, entitlements }
    fs.writeFileSync(cachePath, JSON.stringify(payload))
  } catch {
    // cache write failure is not fatal
  }
}

export function readEntitlements(execPath: string, cachePath?: string): SignedEntitlements {
  if (process.platform !== 'darwin') {
    return { keychainAccessGroup: null, browserPasskey: false }
  }
  const stat = cachePath ? executableStat(execPath) : null
  if (cachePath && stat) {
    const cached = readCachedEntitlements(cachePath, execPath, stat)
    if (cached) {
      return cached
    }
  }
  const result = spawnSync('/usr/bin/codesign', ['-d', '--entitlements', ':-', execPath], {
    encoding: 'utf8',
    timeout: 3000
  })
  let entitlements: SignedEntitlements = { keychainAccessGroup: null, browserPasskey: false }
  if (!result.error && result.status === 0 && result.stdout) {
    entitlements = parseEntitlements(result.stdout)
  }
  if (cachePath && stat) {
    writeCachedEntitlements(cachePath, execPath, stat, entitlements)
  }
  return entitlements
}
