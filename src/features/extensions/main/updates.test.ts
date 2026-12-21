import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import type { ExtensionItem } from './registry'
import { readManifestVersion } from './registry'
import {
  compareExtensionVersions,
  updateStoreExtensions,
  type FetchLike,
  type StoreUpdateEnvironment
} from './updates'

const EXTENSION_A = 'a'.repeat(32)
const EXTENSION_B = 'b'.repeat(32)
const EXTENSION_FOLDER = 'f'.repeat(32)

const tempDirs: string[] = []

function tempStore(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-ext-update-'))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

function writeManifest(folder: string, version: string): void {
  fs.mkdirSync(folder, { recursive: true })
  fs.writeFileSync(
    path.join(folder, 'manifest.json'),
    JSON.stringify({ manifest_version: 3, version, name: 'Test extension' })
  )
}

function installVersion(storeDir: string, id: string, version: string): string {
  const folder = path.join(storeDir, id, `${version}_0`)
  writeManifest(folder, version)
  return folder
}

function updateResponse(versions: Record<string, string>): Response {
  const apps = Object.entries(versions).map(([appid, version]) => ({
    appid,
    updatecheck: { status: 'ok', manifest: { version } }
  }))
  return new Response(`)]}'\n${JSON.stringify({ response: { app: apps } })}`, { status: 200 })
}

interface EnvironmentOptions {
  storeDir: string
  items: ExtensionItem[]
  profileIds?: string[]
  fetchImpl?: FetchLike
  downloadExtension?: (extensionId: string, extensionsDir: string) => Promise<string>
  loadFailureProfiles?: string[]
}

function buildEnvironment(options: EnvironmentOptions): {
  environment: StoreUpdateEnvironment
  events: string[]
} {
  const events: string[] = []
  const profileIds = options.profileIds ?? ['p1', 'p2']
  const loadFailureProfiles = options.loadFailureProfiles ?? []
  const fetchImpl: FetchLike = options.fetchImpl ?? (async () => updateResponse({}))
  const downloadExtension =
    options.downloadExtension ??
    (async (extensionId: string, extensionsDir: string) => {
      const folder = path.join(extensionsDir, extensionId, '0.0.0_0')
      writeManifest(folder, '0.0.0')
      return folder
    })
  const environment: StoreUpdateEnvironment = {
    storeDir: options.storeDir,
    items: options.items,
    profileIds,
    fetchImpl,
    downloadExtension,
    ensureProfileSetup: async (profileId: string) => {
      events.push(`setup:${profileId}`)
    },
    unload: (profileId: string, extensionId: string) => {
      events.push(`unload:${profileId}:${extensionId}`)
    },
    load: async (profileId: string, target: ExtensionItem) => {
      events.push(`load:${profileId}:${target.id}:${target.path}`)
      if (loadFailureProfiles.includes(profileId)) {
        throw new Error('load failed')
      }
    },
    updatePath: (extensionId: string, nextPath: string) => {
      events.push(`path:${extensionId}:${nextPath}`)
      const item = options.items.find((entry) => entry.id === extensionId)
      if (item) {
        item.path = nextPath
      }
    }
  }
  return { environment, events }
}

describe('extension store updates', () => {
  it('compares dotted extension versions', () => {
    expect(compareExtensionVersions('2.2.0', '2.3.0')).toBe(-1)
    expect(compareExtensionVersions('2.10.0', '2.9.9')).toBe(1)
    expect(compareExtensionVersions('1.2', '1.2.0')).toBe(0)
    expect(compareExtensionVersions('1.2', '1.2.1')).toBe(-1)
  })

  it('updates the store folder, state path and every enabled profile', async () => {
    const storeDir = tempStore()
    const oldPath = installVersion(storeDir, EXTENSION_A, '2.2.0')
    const item: ExtensionItem = {
      id: EXTENSION_A,
      source: 'store',
      path: oldPath,
      name: 'Dark Reader',
      disabledIn: ['p3']
    }
    const requests: Array<{ url: string; init?: RequestInit }> = []
    const fetchImpl: FetchLike = async (input, init) => {
      requests.push({ url: String(input), init })
      return updateResponse({ [EXTENSION_A]: '2.3.0' })
    }
    const newPath = path.join(storeDir, EXTENSION_A, '2.3.0_0')
    const { environment, events } = buildEnvironment({
      storeDir,
      items: [item],
      profileIds: ['p1', 'p2', 'p3'],
      fetchImpl,
      downloadExtension: async () => {
        writeManifest(newPath, '2.3.0')
        return newPath
      }
    })

    const result = await updateStoreExtensions(environment)

    expect(result).toEqual({
      checked: 1,
      upToDate: 0,
      updated: [
        {
          id: EXTENSION_A,
          name: 'Dark Reader',
          fromVersion: '2.2.0',
          toVersion: '2.3.0',
          failedProfiles: []
        }
      ],
      failed: []
    })
    expect(item.path).toBe(newPath)
    expect(readManifestVersion(item.path)).toBe('2.3.0')
    expect(fs.existsSync(oldPath)).toBe(false)
    expect(fs.existsSync(newPath)).toBe(true)
    expect(events).toEqual([
      `path:${EXTENSION_A}:${newPath}`,
      `setup:p1`,
      `unload:p1:${EXTENSION_A}`,
      `load:p1:${EXTENSION_A}:${newPath}`,
      `setup:p2`,
      `unload:p2:${EXTENSION_A}`,
      `load:p2:${EXTENSION_A}:${newPath}`
    ])
    expect(requests).toHaveLength(1)
    expect(requests[0].url).toBe('https://update.googleapis.com/service/update2/json')
    expect(requests[0].init?.method).toBe('POST')
    const body = JSON.parse(String(requests[0].init?.body)) as {
      request: { app: Array<{ appid: string }>; os: { os: string; arch: string } }
    }
    expect(body.request.app).toEqual([{ appid: EXTENSION_A, updatecheck: {} }])
    expect(body.request.os.os.length).toBeGreaterThan(0)
  })

  it('leaves extensions unchanged when the store reports no newer version', async () => {
    const storeDir = tempStore()
    const oldPath = installVersion(storeDir, EXTENSION_A, '2.2.0')
    const item: ExtensionItem = {
      id: EXTENSION_A,
      source: 'store',
      path: oldPath,
      name: 'Dark Reader',
      disabledIn: []
    }
    let downloaded = false
    const { environment, events } = buildEnvironment({
      storeDir,
      items: [item],
      fetchImpl: async () => updateResponse({ [EXTENSION_A]: '2.2.0' }),
      downloadExtension: async () => {
        downloaded = true
        return oldPath
      }
    })

    const result = await updateStoreExtensions(environment)

    expect(result).toEqual({ checked: 1, upToDate: 1, updated: [], failed: [] })
    expect(downloaded).toBe(false)
    expect(item.path).toBe(oldPath)
    expect(fs.existsSync(oldPath)).toBe(true)
    expect(events).toEqual([])
  })

  it('checks only store extensions and ignores unpacked folders', async () => {
    const storeDir = tempStore()
    const storePath = installVersion(storeDir, EXTENSION_A, '1.0.0')
    const folderPath = tempStore()
    writeManifest(folderPath, '1.0.0')
    const items: ExtensionItem[] = [
      { id: EXTENSION_A, source: 'store', path: storePath, name: 'Store extension', disabledIn: [] },
      { id: EXTENSION_FOLDER, source: 'folder', path: folderPath, name: 'Folder extension', disabledIn: [] }
    ]
    let requestedIds: string[] = []
    const fetchImpl: FetchLike = async (_input, init) => {
      const body = JSON.parse(String(init?.body)) as { request: { app: Array<{ appid: string }> } }
      requestedIds = body.request.app.map((entry) => entry.appid)
      return updateResponse({ [EXTENSION_A]: '1.0.0', [EXTENSION_FOLDER]: '9.0.0' })
    }
    const { environment } = buildEnvironment({ storeDir, items, fetchImpl })

    const result = await updateStoreExtensions(environment)

    expect(requestedIds).toEqual([EXTENSION_A])
    expect(result.checked).toBe(1)
    expect(result.upToDate).toBe(1)
    expect(result.updated).toEqual([])
    expect(items[1].path).toBe(folderPath)
    expect(fs.existsSync(path.join(folderPath, 'manifest.json'))).toBe(true)
  })

  it('reports download failures without changing other extensions', async () => {
    const storeDir = tempStore()
    const oldA = installVersion(storeDir, EXTENSION_A, '1.0.0')
    const oldB = installVersion(storeDir, EXTENSION_B, '1.0.0')
    const items: ExtensionItem[] = [
      { id: EXTENSION_A, source: 'store', path: oldA, name: 'Broken', disabledIn: [] },
      { id: EXTENSION_B, source: 'store', path: oldB, name: 'Working', disabledIn: [] }
    ]
    const newB = path.join(storeDir, EXTENSION_B, '2.0.0_0')
    const { environment } = buildEnvironment({
      storeDir,
      items,
      fetchImpl: async () => updateResponse({ [EXTENSION_A]: '2.0.0', [EXTENSION_B]: '2.0.0' }),
      downloadExtension: async (extensionId) => {
        if (extensionId === EXTENSION_A) {
          throw new Error('network down')
        }
        writeManifest(newB, '2.0.0')
        return newB
      }
    })

    const result = await updateStoreExtensions(environment)

    expect(result.updated).toHaveLength(1)
    expect(result.updated[0].id).toBe(EXTENSION_B)
    expect(result.failed).toEqual([{ id: EXTENSION_A, name: 'Broken', error: 'network down' }])
    expect(items[0].path).toBe(oldA)
    expect(fs.existsSync(oldA)).toBe(true)
    expect(items[1].path).toBe(newB)
    expect(fs.existsSync(oldB)).toBe(false)
  })

  it('removes an unexpected download that is not newer and keeps the installed one', async () => {
    const storeDir = tempStore()
    const oldPath = installVersion(storeDir, EXTENSION_A, '2.0.0')
    const item: ExtensionItem = {
      id: EXTENSION_A,
      source: 'store',
      path: oldPath,
      name: 'Same version',
      disabledIn: []
    }
    const downloadedPath = path.join(storeDir, EXTENSION_A, 'extra')
    const { environment } = buildEnvironment({
      storeDir,
      items: [item],
      fetchImpl: async () => updateResponse({ [EXTENSION_A]: '3.0.0' }),
      downloadExtension: async () => {
        writeManifest(downloadedPath, '2.0.0')
        return downloadedPath
      }
    })

    const result = await updateStoreExtensions(environment)

    expect(result.updated).toEqual([])
    expect(result.failed).toHaveLength(1)
    expect(result.failed[0].error).toBe('No newer version found (downloaded 2.0.0)')
    expect(item.path).toBe(oldPath)
    expect(fs.existsSync(oldPath)).toBe(true)
    expect(fs.existsSync(downloadedPath)).toBe(false)
  })

  it('keeps the new version when a profile fails to reload and reports that profile', async () => {
    const storeDir = tempStore()
    const oldPath = installVersion(storeDir, EXTENSION_A, '1.0.0')
    const item: ExtensionItem = {
      id: EXTENSION_A,
      source: 'store',
      path: oldPath,
      name: 'Reload failure',
      disabledIn: ['p3']
    }
    const newPath = path.join(storeDir, EXTENSION_A, '2.0.0_0')
    const { environment, events } = buildEnvironment({
      storeDir,
      items: [item],
      profileIds: ['p1', 'p2', 'p3'],
      fetchImpl: async () => updateResponse({ [EXTENSION_A]: '2.0.0' }),
      downloadExtension: async () => {
        writeManifest(newPath, '2.0.0')
        return newPath
      },
      loadFailureProfiles: ['p2']
    })

    const result = await updateStoreExtensions(environment)

    expect(result.updated).toEqual([
      {
        id: EXTENSION_A,
        name: 'Reload failure',
        fromVersion: '1.0.0',
        toVersion: '2.0.0',
        failedProfiles: ['p2']
      }
    ])
    expect(result.failed).toEqual([])
    expect(item.path).toBe(newPath)
    expect(fs.existsSync(oldPath)).toBe(false)
    expect(events).toContain(`load:p1:${EXTENSION_A}:${newPath}`)
    expect(events).toContain(`load:p2:${EXTENSION_A}:${newPath}`)
    expect(events.some((event) => event.includes('p3'))).toBe(false)
  })

  it('updates files even when the extension is off in every profile', async () => {
    const storeDir = tempStore()
    const oldPath = installVersion(storeDir, EXTENSION_A, '1.0.0')
    const item: ExtensionItem = {
      id: EXTENSION_A,
      source: 'store',
      path: oldPath,
      name: 'Off everywhere',
      disabledIn: ['p1', 'p2']
    }
    const newPath = path.join(storeDir, EXTENSION_A, '2.0.0_0')
    const { environment, events } = buildEnvironment({
      storeDir,
      items: [item],
      fetchImpl: async () => updateResponse({ [EXTENSION_A]: '2.0.0' }),
      downloadExtension: async () => {
        writeManifest(newPath, '2.0.0')
        return newPath
      }
    })

    const result = await updateStoreExtensions(environment)

    expect(result.updated[0].failedProfiles).toEqual([])
    expect(item.path).toBe(newPath)
    expect(item.disabledIn).toEqual(['p1', 'p2'])
    expect(events).toEqual([`path:${EXTENSION_A}:${newPath}`])
    expect(fs.existsSync(oldPath)).toBe(false)
  })

  it('rejects with a clear error when the update service is unreachable or fails', async () => {
    const storeDir = tempStore()
    const oldPath = installVersion(storeDir, EXTENSION_A, '1.0.0')
    const item: ExtensionItem = {
      id: EXTENSION_A,
      source: 'store',
      path: oldPath,
      name: 'Network failure',
      disabledIn: []
    }
    const httpFailure = buildEnvironment({
      storeDir,
      items: [item],
      fetchImpl: async () => new Response('', { status: 503 })
    })
    await expect(updateStoreExtensions(httpFailure.environment)).rejects.toThrow(
      "Couldn't check for updates (HTTP 503)."
    )

    const networkFailure = buildEnvironment({
      storeDir,
      items: [item],
      fetchImpl: async () => {
        throw new TypeError('fetch failed')
      }
    })
    await expect(updateStoreExtensions(networkFailure.environment)).rejects.toThrow(
      "Couldn't check for updates. Check your connection and try again."
    )
    expect(item.path).toBe(oldPath)
    expect(fs.existsSync(oldPath)).toBe(true)
  })

  it('rejects an invalid update service response', async () => {
    const storeDir = tempStore()
    const oldPath = installVersion(storeDir, EXTENSION_A, '1.0.0')
    const item: ExtensionItem = {
      id: EXTENSION_A,
      source: 'store',
      path: oldPath,
      name: 'Invalid response',
      disabledIn: []
    }
    const { environment } = buildEnvironment({
      storeDir,
      items: [item],
      fetchImpl: async () => new Response(")]}'\nnot json", { status: 200 })
    })

    await expect(updateStoreExtensions(environment)).rejects.toThrow(
      'The Chrome Web Store update service returned an invalid response'
    )
    expect(item.path).toBe(oldPath)
  })

  it('reports store extensions whose files are missing without calling the update service', async () => {
    const storeDir = tempStore()
    const missingPath = path.join(storeDir, EXTENSION_A, '1.0.0_0')
    const item: ExtensionItem = {
      id: EXTENSION_A,
      source: 'store',
      path: missingPath,
      name: 'Missing files',
      disabledIn: []
    }
    let fetched = false
    const { environment } = buildEnvironment({
      storeDir,
      items: [item],
      fetchImpl: async () => {
        fetched = true
        return updateResponse({})
      }
    })

    const result = await updateStoreExtensions(environment)

    expect(fetched).toBe(false)
    expect(result).toEqual({
      checked: 0,
      upToDate: 0,
      updated: [],
      failed: [{ id: EXTENSION_A, name: 'Missing files', error: `Files not found: ${missingPath}` }]
    })
  })

  it('returns an empty result when no store extensions are installed', async () => {
    const storeDir = tempStore()
    let fetched = false
    const { environment } = buildEnvironment({
      storeDir,
      items: [],
      fetchImpl: async () => {
        fetched = true
        return updateResponse({})
      }
    })

    const result = await updateStoreExtensions(environment)

    expect(fetched).toBe(false)
    expect(result).toEqual({ checked: 0, upToDate: 0, updated: [], failed: [] })
  })
})
