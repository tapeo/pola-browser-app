import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import type { DrmBrowserOption } from '@/shared/common/types'

import type { DrmBrowserDriver } from './platform'
import { spawnDetached } from './spawn'

interface DarwinBrowserCandidate {
  id: string
  name: string
  bundle: string
}

export interface DarwinDrmBrowserDeps {
  homeDir(): string
  execPath: string
  fileExists(path: string): boolean
  openApp(appPath: string, url: string): Promise<boolean>
}

const DARWIN_CANDIDATES: readonly DarwinBrowserCandidate[] = [
  { id: 'safari', name: 'Safari', bundle: 'Safari.app' },
  { id: 'chrome', name: 'Google Chrome', bundle: 'Google Chrome.app' },
  { id: 'edge', name: 'Microsoft Edge', bundle: 'Microsoft Edge.app' },
  { id: 'firefox', name: 'Firefox', bundle: 'Firefox.app' },
  { id: 'brave', name: 'Brave', bundle: 'Brave Browser.app' },
  { id: 'arc', name: 'Arc', bundle: 'Arc.app' },
  { id: 'chromium', name: 'Chromium', bundle: 'Chromium.app' },
  { id: 'opera', name: 'Opera', bundle: 'Opera.app' },
  { id: 'vivaldi', name: 'Vivaldi', bundle: 'Vivaldi.app' }
]

function isPolaBundle(appPath: string, execPath: string): boolean {
  const base = path.posix.basename(appPath).toLowerCase()
  if (base === 'pola.app' || base === 'pola dev.app') {
    return true
  }
  const normalized = appPath.replace(/\/+$/, '')
  if (execPath === normalized) {
    return true
  }
  return execPath.startsWith(`${normalized}/`)
}

function defaultDeps(): DarwinDrmBrowserDeps {
  return {
    homeDir: () => os.homedir(),
    execPath: process.execPath,
    fileExists: (candidate) => fs.existsSync(candidate),
    openApp: (appPath, url) => spawnDetached('/usr/bin/open', ['-a', appPath, url])
  }
}

export function createDarwinDrmBrowserDriver(deps: DarwinDrmBrowserDeps = defaultDeps()): DrmBrowserDriver {
  let discovered: Map<string, string> | null = null

  function discover(): Map<string, string> {
    const result = new Map<string, string>()
    const dirs = ['/Applications', '/System/Applications', path.posix.join(deps.homeDir(), 'Applications')]
    for (const candidate of DARWIN_CANDIDATES) {
      for (const directory of dirs) {
        const appPath = path.posix.join(directory, candidate.bundle)
        if (isPolaBundle(appPath, deps.execPath)) {
          continue
        }
        if (!deps.fileExists(appPath)) {
          continue
        }
        result.set(candidate.id, appPath)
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
      for (const candidate of DARWIN_CANDIDATES) {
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
      const appPath = paths().get(browserId)
      if (!appPath) {
        return false
      }
      try {
        return await deps.openApp(appPath, url)
      } catch {
        return false
      }
    }
  }
}

export const darwinDrmBrowserDriver = createDarwinDrmBrowserDriver()
