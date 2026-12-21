import fs from 'node:fs'
import path from 'node:path'

import type { DrmBrowserOption } from '@/shared/common/types'

import type { DrmBrowserDriver } from './platform'
import { spawnDetached } from './spawn'

interface Win32BrowserCandidate {
  id: string
  name: string
  relativePath: string
}

export interface Win32DrmBrowserDeps {
  env: Record<string, string | undefined>
  execPath: string
  fileExists(path: string): boolean
  openExecutable(path: string, url: string): Promise<boolean>
}

const WIN32_CANDIDATES: readonly Win32BrowserCandidate[] = [
  { id: 'edge', name: 'Microsoft Edge', relativePath: 'Microsoft\\Edge\\Application\\msedge.exe' },
  { id: 'chrome', name: 'Google Chrome', relativePath: 'Google\\Chrome\\Application\\chrome.exe' },
  { id: 'firefox', name: 'Firefox', relativePath: 'Mozilla Firefox\\firefox.exe' },
  { id: 'brave', name: 'Brave', relativePath: 'BraveSoftware\\Brave-Browser\\Application\\brave.exe' },
  { id: 'opera', name: 'Opera', relativePath: 'Programs\\Opera\\opera.exe' },
  { id: 'vivaldi', name: 'Vivaldi', relativePath: 'Vivaldi\\Application\\vivaldi.exe' },
  { id: 'chromium', name: 'Chromium', relativePath: 'Chromium\\Application\\chrome.exe' }
]

function rootDirectories(env: Record<string, string | undefined>): string[] {
  const keys = ['ProgramFiles', 'ProgramFiles(x86)', 'LOCALAPPDATA']
  const roots: string[] = []
  for (const key of keys) {
    const value = env[key]
    if (typeof value !== 'string' || value.trim().length === 0) {
      continue
    }
    roots.push(value.trim())
  }
  return roots
}

function isPolaExecutable(exePath: string, execPath: string): boolean {
  const base = path.win32.basename(exePath).toLowerCase()
  if (base.includes('pola')) {
    return true
  }
  return execPath !== '' && exePath.toLowerCase() === execPath.toLowerCase()
}

function defaultDeps(): Win32DrmBrowserDeps {
  return {
    env: { ...process.env },
    execPath: process.execPath,
    fileExists: (candidate) => path.win32.isAbsolute(candidate) && existsWindowsPath(candidate),
    openExecutable: (exePath, url) => spawnDetached(exePath, [url])
  }
}

function existsWindowsPath(candidate: string): boolean {
  try {
    return fs.statSync(candidate).isFile()
  } catch {
    return false
  }
}

export function createWin32DrmBrowserDriver(deps: Win32DrmBrowserDeps = defaultDeps()): DrmBrowserDriver {
  let discovered: Map<string, string> | null = null

  function discover(): Map<string, string> {
    const result = new Map<string, string>()
    const roots = rootDirectories(deps.env)
    for (const candidate of WIN32_CANDIDATES) {
      for (const root of roots) {
        const exePath = path.win32.join(root, candidate.relativePath)
        if (isPolaExecutable(exePath, deps.execPath)) {
          continue
        }
        if (!deps.fileExists(exePath)) {
          continue
        }
        result.set(candidate.id, exePath)
        break
      }
    }
    return result
  }

  function paths(): Map<string, string> {
    if (!discovered) {
      discovered = discover()
    }
    return discovered
  }

  return {
    availableBrowsers() {
      const result: DrmBrowserOption[] = []
      const found = paths()
      for (const candidate of WIN32_CANDIDATES) {
        if (found.has(candidate.id)) {
          result.push({ id: candidate.id, name: candidate.name })
        }
      }
      return result
    },
    iconPath(browserId) {
      return paths().get(browserId) ?? null
    },
    async openInBrowser(browserId, url) {
      const exePath = paths().get(browserId)
      if (!exePath) {
        return false
      }
      try {
        return await deps.openExecutable(exePath, url)
      } catch {
        return false
      }
    }
  }
}

export const win32DrmBrowserDriver = createWin32DrmBrowserDriver()
