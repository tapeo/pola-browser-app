import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type {
  ExtensionUpdateFailure,
  ExtensionUpdateResult
} from '@/shared/common/types'
import { t } from '@/shared/main/i18n'
import { extensionUpdateServicePlatform, extensionsPlatform } from './platform'
import { isEnabledIn, readManifestVersion, type ExtensionItem } from './registry'
import { errorMessage } from './queue'

export type FetchLike = (input: string | URL | Request, init?: RequestInit) => Promise<Response>

const UPDATE_ENDPOINT = 'https://update.googleapis.com/service/update2/json'
const UPDATE_RESPONSE_PREFIX = ")]}'\n"
const FALLBACK_CHROME_VERSION = '131.0.6778.109'
const sessionId = randomUUID()

export interface StoreUpdateEnvironment {
  storeDir: string
  items: ExtensionItem[]
  profileIds: string[]
  fetchImpl: FetchLike
  downloadExtension(extensionId: string, extensionsDir: string): Promise<string>
  ensureProfileSetup(profileId: string): Promise<void>
  unload(profileId: string, extensionId: string): void
  load(profileId: string, target: ExtensionItem): Promise<void>
  updatePath(extensionId: string, nextPath: string): void
}

export function compareExtensionVersions(left: string, right: string): number {
  const leftParts = left.split('.')
  const rightParts = right.split('.')
  let length = leftParts.length
  if (rightParts.length > length) {
    length = rightParts.length
  }
  for (let index = 0; index < length; index += 1) {
    const leftPart = leftParts[index] ?? '0'
    const rightPart = rightParts[index] ?? '0'
    const leftNumber = Number.parseInt(leftPart, 10)
    const rightNumber = Number.parseInt(rightPart, 10)
    let leftValue = 0
    let rightValue = 0
    if (Number.isFinite(leftNumber)) {
      leftValue = leftNumber
    }
    if (Number.isFinite(rightNumber)) {
      rightValue = rightNumber
    }
    if (leftValue > rightValue) {
      return 1
    }
    if (leftValue < rightValue) {
      return -1
    }
  }
  return 0
}

function parseUpdateResponse(text: string): Map<string, string> {
  const versions = new Map<string, string>()
  if (!text.startsWith(UPDATE_RESPONSE_PREFIX)) {
    return versions
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(text.slice(UPDATE_RESPONSE_PREFIX.length))
  } catch {
    throw new Error(t('The Chrome Web Store update service returned an invalid response'))
  }
  const response = (parsed as { response?: { app?: unknown } }).response
  if (!response || !Array.isArray(response.app)) {
    return versions
  }
  for (const entry of response.app) {
    if (!entry || typeof entry !== 'object') {
      continue
    }
    const app = entry as {
      appid?: unknown
      updatecheck?: { status?: unknown; manifest?: { version?: unknown } }
    }
    if (typeof app.appid !== 'string') {
      continue
    }
    if (app.updatecheck?.status !== 'ok') {
      continue
    }
    const version = app.updatecheck.manifest?.version
    if (typeof version === 'string' && version.trim() !== '') {
      versions.set(app.appid, version.trim())
    }
  }
  return versions
}

async function requestUpdateVersions(
  extensionIds: string[],
  fetchImpl: FetchLike
): Promise<Map<string, string>> {
  if (extensionIds.length === 0) {
    return new Map()
  }
  let chromeVersion = FALLBACK_CHROME_VERSION
  if (process.versions.chrome) {
    chromeVersion = process.versions.chrome
  }
  const osInfo = extensionUpdateServicePlatform(extensionsPlatform)
  let response: Response
  try {
    response = await fetchImpl(UPDATE_ENDPOINT, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'X-Goog-Update-Interactivity': 'bg',
        'X-Goog-Update-AppId': extensionIds.join(','),
        'X-Goog-Update-Updater': `chromiumcrx-${chromeVersion}`
      },
      body: JSON.stringify({
        request: {
          '@updater': 'electron-chrome-web-store',
          acceptformat: 'crx3',
          app: extensionIds.map((appid) => ({ appid, updatecheck: {} })),
          os: osInfo,
          prodversion: chromeVersion,
          protocol: '3.1',
          requestid: randomUUID(),
          sessionid: sessionId,
          testsource: process.env.NODE_ENV === 'production' ? '' : 'electron_dev'
        }
      })
    })
  } catch (error) {
    throw new Error(t("Couldn't check for updates. Check your connection and try again. {error}", { error: errorMessage(error) }))
  }
  if (!response.ok) {
    throw new Error(t("Couldn't check for updates (HTTP {status}).", { status: response.status }))
  }
  const text = await response.text()
  return parseUpdateResponse(text)
}

function isInsideStore(storeDir: string, targetPath: string): boolean {
  const relative = path.relative(path.resolve(storeDir), path.resolve(targetPath))
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative)
}

function removeDownloadedPath(storeDir: string, downloadedPath: string, installedPath: string): void {
  if (!downloadedPath) {
    return
  }
  if (path.resolve(downloadedPath) === path.resolve(installedPath)) {
    return
  }
  if (!isInsideStore(storeDir, downloadedPath)) {
    return
  }
  fs.rmSync(downloadedPath, { recursive: true, force: true })
}

function removeOldPath(storeDir: string, oldPath: string, nextPath: string): void {
  if (path.resolve(oldPath) === path.resolve(nextPath)) {
    return
  }
  if (!isInsideStore(storeDir, oldPath)) {
    return
  }
  fs.rmSync(oldPath, { recursive: true, force: true })
}

export async function updateStoreExtensions(environment: StoreUpdateEnvironment): Promise<ExtensionUpdateResult> {
  const result: ExtensionUpdateResult = {
    checked: 0,
    upToDate: 0,
    updated: [],
    failed: []
  }
  const storeItems = environment.items.filter((item) => item.source === 'store')
  if (storeItems.length === 0) {
    return result
  }
  const currentVersions = new Map<string, string>()
  const candidates: ExtensionItem[] = []
  for (const item of storeItems) {
    const version = readManifestVersion(item.path)
    if (!version) {
      const failure: ExtensionUpdateFailure = {
        id: item.id,
        name: item.name,
        error: t('Files not found: {path}', { path: item.path })
      }
      result.failed.push(failure)
      continue
    }
    currentVersions.set(item.id, version)
    candidates.push(item)
  }
  if (candidates.length === 0) {
    return result
  }
  result.checked = candidates.length
  const availableVersions = await requestUpdateVersions(
    candidates.map((item) => item.id),
    environment.fetchImpl
  )
  for (const item of candidates) {
    const currentVersion = currentVersions.get(item.id) ?? ''
    const availableVersion = availableVersions.get(item.id)
    let hasUpdate = false
    if (availableVersion && compareExtensionVersions(availableVersion, currentVersion) > 0) {
      hasUpdate = true
    }
    if (!hasUpdate) {
      result.upToDate += 1
      continue
    }
    let downloadedPath = ''
    let nextVersion = ''
    try {
      downloadedPath = await environment.downloadExtension(item.id, environment.storeDir)
      if (!isInsideStore(environment.storeDir, downloadedPath)) {
        throw new Error(t('Downloaded extension files are outside the extension store'))
      }
      nextVersion = readManifestVersion(downloadedPath)
      if (!nextVersion) {
        throw new Error(t('Downloaded extension has no version'))
      }
      if (compareExtensionVersions(nextVersion, currentVersion) <= 0) {
        throw new Error(t('No newer version found (downloaded {version})', { version: nextVersion }))
      }
    } catch (error) {
      removeDownloadedPath(environment.storeDir, downloadedPath, item.path)
      result.failed.push({ id: item.id, name: item.name, error: errorMessage(error) })
      continue
    }
    const previousPath = item.path
    const updatedItem: ExtensionItem = { ...item, path: downloadedPath }
    environment.updatePath(item.id, downloadedPath)
    const failedProfiles: string[] = []
    for (const profileId of environment.profileIds) {
      if (!isEnabledIn(updatedItem, profileId)) {
        continue
      }
      try {
        await environment.ensureProfileSetup(profileId)
        environment.unload(profileId, item.id)
        await environment.load(profileId, updatedItem)
      } catch {
        failedProfiles.push(profileId)
      }
    }
    removeOldPath(environment.storeDir, previousPath, downloadedPath)
    result.updated.push({
      id: item.id,
      name: item.name,
      fromVersion: currentVersion,
      toVersion: nextVersion,
      failedProfiles
    })
  }
  return result
}
