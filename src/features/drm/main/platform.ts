import fs from 'node:fs'

import { resolvePlatform, type PolaPlatform } from '@/shared/common/platform'
import type { DrmBrowserOption } from '@/shared/common/types'

import { darwinDrmBrowserDriver } from './platform.darwin'
import { spawnDetached } from './spawn'
import { win32DrmBrowserDriver } from './platform.win32'

export interface DrmBrowserDriver {
  availableBrowsers(): DrmBrowserOption[]
  iconPath(browserId: string): string | null
  openInBrowser(browserId: string, url: string): Promise<boolean>
}

export interface LinuxDrmBrowserDeps {
  pathEnv: string
  execPath: string
  isExecutable(path: string): boolean
  openExecutable(path: string, url: string): Promise<boolean>
}

interface LinuxBrowserCandidate {
  id: string
  name: string
  executables: string[]
}

const LINUX_CANDIDATES: readonly LinuxBrowserCandidate[] = [
  { id: 'chrome', name: 'Google Chrome', executables: ['google-chrome', 'google-chrome-stable'] },
  { id: 'chromium', name: 'Chromium', executables: ['chromium', 'chromium-browser'] },
  { id: 'edge', name: 'Microsoft Edge', executables: ['microsoft-edge', 'microsoft-edge-stable'] },
  { id: 'firefox', name: 'Firefox', executables: ['firefox'] },
  { id: 'brave', name: 'Brave', executables: ['brave-browser', 'brave'] },
  { id: 'vivaldi', name: 'Vivaldi', executables: ['vivaldi-stable', 'vivaldi'] },
  { id: 'opera', name: 'Opera', executables: ['opera'] }
]

function isPolaExecutable(filePath: string, execPath: string): boolean {
  const parts = filePath.split('/')
  const base = (parts[parts.length - 1] ?? '').toLowerCase()
  if (base.includes('pola')) {
    return true
  }
  return execPath !== '' && filePath === execPath
}

export function createLinuxDrmBrowserDriver(deps: LinuxDrmBrowserDeps): DrmBrowserDriver {
  let discovered: Map<string, string> | null = null

  function discover(): Map<string, string> {
    const result = new Map<string, string>()
    const dirs = deps.pathEnv.split(':').filter((entry) => entry.length > 0)
    for (const candidate of LINUX_CANDIDATES) {
      for (const directory of dirs) {
        let found = ''
        for (const executable of candidate.executables) {
          const trimmed = directory.replace(/\/+$/, '')
          const filePath = `${trimmed}/${executable}`
          if (isPolaExecutable(filePath, deps.execPath)) {
            continue
          }
          if (!deps.isExecutable(filePath)) {
            continue
          }
          found = filePath
          break
        }
        if (found) {
          result.set(candidate.id, found)
          break
        }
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
      for (const candidate of LINUX_CANDIDATES) {
        if (found.has(candidate.id)) {
          result.push({ id: candidate.id, name: candidate.name })
        }
      }
      return result
    },
    iconPath() {
      return null
    },
    async openInBrowser(browserId, url) {
      const executable = paths().get(browserId)
      if (!executable) {
        return false
      }
      try {
        return await deps.openExecutable(executable, url)
      } catch {
        return false
      }
    }
  }
}

function linuxIsExecutable(filePath: string): boolean {
  try {
    const stats = fs.statSync(filePath)
    if (!stats.isFile()) {
      return false
    }
    fs.accessSync(filePath, fs.constants.X_OK)
    return true
  } catch {
    return false
  }
}

const linuxDrmBrowserDriver = createLinuxDrmBrowserDriver({
  pathEnv: process.env.PATH ?? '',
  execPath: process.execPath,
  isExecutable: linuxIsExecutable,
  openExecutable(filePath, url) {
    return spawnDetached(filePath, [url])
  }
})

const DRIVERS: Record<PolaPlatform, DrmBrowserDriver> = {
  darwin: darwinDrmBrowserDriver,
  win32: win32DrmBrowserDriver,
  linux: linuxDrmBrowserDriver
}

export function drmBrowserDriverFor(platform: PolaPlatform): DrmBrowserDriver {
  return DRIVERS[platform]
}

export const drmHostPlatform: NodeJS.Platform = process.platform
export const drmBrowserDriver = drmBrowserDriverFor(resolvePlatform(drmHostPlatform))

