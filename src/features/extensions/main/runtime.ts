import { t } from '@/shared/main/i18n'
import fs from 'node:fs'
import path from 'node:path'
import { app, session as electronSession } from 'electron'
import type { Session } from 'electron'
import type { ElectronChromeExtensions as ElectronChromeExtensionsType } from 'electron-chrome-extensions'
import { ensureIdentityReady, partitionFor, getSession as getProfileSession } from '@/features/profiles/main'
import { mainOutPath } from '@/shared/main/app-paths'
import { getMainWindow, withWindow } from '@/features/shell/main'
import { findTabManagerByContentsId, getTabManager, getTabManagers, onTabManagerCreated, withOwnerTab } from '@/features/tabs/main'
import { showMessage } from '@/shared/main/dialogs'
import type { FeatureContext } from '@/shared/main/feature'
import type { SliceHandle } from '@/shared/main/store'
import { isEnabledIn, type ExtensionItem, type ExtensionSource, type ExtensionsSlice } from './registry'

export interface StoreInstallDetails {
  id: string
  localizedName: string
  icon?: Electron.NativeImage
}

export interface ExtensionHooks {
  beforeInstall(details: StoreInstallDetails, profileId: string): Promise<{ action: 'allow' | 'deny' }>
  onLoaded(profileId: string, extension: Electron.Extension): void
  onUnexpectedUnload(profileId: string, extensionId: string): void
}

export interface ExtensionTarget {
  id: string
  path: string
  source: ExtensionSource
}

let ctxRef: FeatureContext | null = null
let itemsHandle: SliceHandle<ExtensionsSlice> | null = null
let hooks: ExtensionHooks | null = null

type ChromeExtensionsModule = typeof import('electron-chrome-extensions')
type ChromeWebStoreModule = typeof import('electron-chrome-web-store')

let chromeExtensionsModule: ChromeExtensionsModule | null = null
let chromeWebStoreModule: ChromeWebStoreModule | null = null
let crxProtocolHandled = false
let suppressSelectTabDepth = 0

function withSuppressedTabSelection<T>(fn: () => T): T {
  suppressSelectTabDepth += 1
  try {
    return fn()
  } finally {
    suppressSelectTabDepth -= 1
  }
}

const instances = new Map<string, ElectronChromeExtensionsType>()
const startedProfiles = new Set<string>()
const setupPromises = new Map<string, Promise<void>>()
const setupDone = new Set<string>()
const expectedUnloads = new Set<string>()

async function loadChromeExtensionsModule(): Promise<ChromeExtensionsModule> {
  if (!chromeExtensionsModule) {
    chromeExtensionsModule = await import('electron-chrome-extensions')
  }
  if (!crxProtocolHandled) {
    crxProtocolHandled = true
    try {
      chromeExtensionsModule.ElectronChromeExtensions.handleCRXProtocol(electronSession.defaultSession)
    } catch (error) {
      console.error('[pola] CRX protocol not registered', error)
    }
  }
  return chromeExtensionsModule
}

async function loadChromeWebStoreModule(): Promise<ChromeWebStoreModule> {
  if (!chromeWebStoreModule) {
    chromeWebStoreModule = await import('electron-chrome-web-store')
  }
  return chromeWebStoreModule
}

export function initExtensionsRuntime(ctx: FeatureContext, slice: SliceHandle<ExtensionsSlice>): void {
  ctxRef = ctx
  itemsHandle = slice
}

export function setExtensionHooks(next: ExtensionHooks): void {
  hooks = next
}

export function notifyExtensions(): void {
  ctxRef?.ui.notify()
}

export function getExtensionItems(): ExtensionItem[] {
  return itemsHandle?.get().items ?? []
}

export function updateExtensionItems(mutate: (items: ExtensionItem[]) => void): void {
  itemsHandle?.update((draft) => mutate(draft.items))
}

export function extensionsStoreDir(): string {
  return path.join(app.getPath('userData'), 'Extensions', 'store')
}

export function isStorePath(extensionPath: string): boolean {
  const relative = path.relative(extensionsStoreDir(), extensionPath)
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative)
}

function peekSession(profileId: string): Session {
  return electronSession.fromPartition(partitionFor(profileId))
}

export function loadedExtensions(profileId: string): Electron.Extension[] {
  return peekSession(profileId).extensions.getAllExtensions()
}

export function loadedExtension(profileId: string, extensionId: string): Electron.Extension | null {
  return peekSession(profileId).extensions.getExtension(extensionId)
}

export function isLoaded(profileId: string, extensionId: string): boolean {
  return loadedExtension(profileId, extensionId) !== null
}

export function isProfileSetupDone(profileId: string): boolean {
  return setupDone.has(profileId)
}

export async function ensureProfileSetup(profileId: string): Promise<Session> {
  const profileSession = getProfileSession(profileId)
  const pending = setupPromises.get(profileId)
  if (pending) {
    await pending
  }
  return profileSession
}

export async function loadExtensionInSession(profileId: string, target: ExtensionTarget): Promise<Electron.Extension> {
  const profileSession = peekSession(profileId)
  let existing: Electron.Extension | null = null
  if (target.id) {
    existing = profileSession.extensions.getExtension(target.id)
  } else {
    existing = profileSession.extensions.getAllExtensions().find((extension) => extension.path === target.path) ?? null
  }
  if (existing) {
    return existing
  }
  let options: Electron.LoadExtensionOptions | undefined
  if (target.source === 'folder') {
    options = { allowFileAccess: true }
  }
  const extension = await profileSession.extensions.loadExtension(target.path, options)
  const worker = extension.manifest?.background?.service_worker
  if (extension.manifest?.manifest_version === 3 && typeof worker === 'string') {
    try {
      await profileSession.serviceWorkers.startWorkerForScope(`chrome-extension://${extension.id}`)
    } catch {
      return extension
    }
  }
  return extension
}

export function unloadExtension(profileId: string, extensionId: string): boolean {
  const profileSession = peekSession(profileId)
  if (!profileSession.extensions.getExtension(extensionId)) {
    return false
  }
  expectedUnloads.add(`${profileId}:${extensionId}`)
  profileSession.extensions.removeExtension(extensionId)
  return true
}

export function forgetProfile(profileId: string): void {
  instances.delete(profileId)
  startedProfiles.delete(profileId)
  setupPromises.delete(profileId)
  setupDone.delete(profileId)
  const prefix = `${profileId}:`
  for (const key of [...expectedUnloads]) {
    if (key.startsWith(prefix)) {
      expectedUnloads.delete(key)
    }
  }
}

type TabOwner = NonNullable<ReturnType<typeof findTabManagerByContentsId>>

// The extension library calls these from webContents events, outside any window context, so the tab is
// looked up by its webContents, and commands run in the window that owns the tab.
function runInTabWindow(owner: TabOwner, fn: () => unknown): void {
  withWindow(owner.manager.getWindowOfTab(owner.tabId), fn)
}

async function createExtensionTab(
  url: string | undefined,
  active: boolean
): Promise<[Electron.WebContents, Electron.BaseWindow] | null> {
  const manager = getTabManager()
  const targetUrl = url && url.length > 0 ? url : 'about:blank'
  const result = await ctxRef?.commands.execute('tabs.create', { url: targetUrl, background: !active }, { source: 'extension' })
  if (!result || !result.ok) {
    return null
  }
  const tabId = result.result as string
  manager.ensureView(tabId)
  const webContents = manager.getWebContents(tabId)
  const window = getMainWindow()
  if (!webContents || !window) {
    return null
  }
  return [webContents, window]
}


function confinePreloadScript(profileSession: Session, id: string, includeGlobs: string[]): void {
  try {
    const scripts = profileSession.getPreloadScripts()
    const found = scripts.find((script) => script.id === id)
    if (!found || found.includeGlobs) {
      return
    }
    profileSession.unregisterPreloadScript(id)
    profileSession.registerPreloadScript({
      id,
      type: found.type ?? 'frame',
      filePath: found.filePath,
      includeGlobs
    })
  } catch (error) {
    console.error(`[pola] could not confine preload ${id}`, error)
  }
}

const EXTENSION_PRELOAD_GLOBS = ['chrome-extension://**']
const WEBSTORE_PRELOAD_GLOBS = ['https://chromewebstore.google.com/**', 'https://chrome.google.com/webstore/**']

function registerCompatScripts(profileSession: Session): void {
  const compatPath = mainOutPath('preload', 'extensionsCompat.js')
  try {
    profileSession.registerPreloadScript({
      id: 'pola-extensions-compat-sw',
      type: 'service-worker',
      filePath: compatPath
    })
    profileSession.registerPreloadScript({
      id: 'pola-extensions-compat-frame',
      type: 'frame',
      filePath: compatPath,
      includeGlobs: ['chrome-extension://**']
    })
  } catch (error) {
    console.error('[pola] extension compatibility not registered', error)
  }
}

async function createChromeExtensions(profileId: string, profileSession: Session): Promise<void> {
  try {
    const { ElectronChromeExtensions } = await loadChromeExtensionsModule()
    const instance = new ElectronChromeExtensions({
      session: profileSession,
      createTab: async (details) => {
        const created = await createExtensionTab(details.url, details.active !== false)
        if (!created) {
          throw new Error(t("Couldn't create the tab"))
        }
        return created
      },
      selectTab: (tab) => {
        if (suppressSelectTabDepth > 0) {
          return
        }
        const owner = findTabManagerByContentsId(tab.id)
        if (owner && !owner.manager.isBackgroundAdoption(owner.tabId)) {
          const targetTabId = owner.manager.getPreviewParentId(owner.tabId) ?? owner.tabId
          runInTabWindow(owner, () => ctxRef?.commands.execute('tabs.activate', { tabId: targetTabId }, { source: 'extension' }))
        }
      },
      removeTab: (tab) => {
        let tabWebContentsId: number
        try {
          tabWebContentsId = tab.id
        } catch {
          return
        }
        const owner = findTabManagerByContentsId(tabWebContentsId)
        if (!owner || owner.manager.isInternalRemoval(tabWebContentsId)) {
          return
        }
        const { tabId } = owner
        runInTabWindow(owner, () => ctxRef?.commands.execute('tabs.close', { tabId }, { source: 'extension' }))
      },
      createWindow: async (details) => {
        let url = 'about:blank'
        if (Array.isArray(details.url)) {
          url = details.url[0] ?? 'about:blank'
        } else if (details.url) {
          url = details.url
        }
        await createExtensionTab(url, true)
        const window = getMainWindow()
        if (!window) {
          throw new Error(t('Window not available'))
        }
        return window
      },
      removeWindow: () => {
        return
      },
      assignTabDetails: (tabDetails, webContents) => {
        withOwnerTab(webContents.id, (manager, tabId) => {
          const runtime = manager.getRuntime(tabId)
          tabDetails.discarded = !runtime.loaded
          tabDetails.active = manager.getActiveTabId() === tabId
        })
      },
      requestPermissions: async (extension, permissions) => {
        const window = getMainWindow()
        const answer = await showMessage(window, {
          type: 'question',
          buttons: [t('Allow'), t('Block')],
          defaultId: 1,
          cancelId: 1,
          message: t('The "{name}" extension is requesting new permissions', { name: extension.name }),
          detail: JSON.stringify({ permissions: permissions.permissions ?? [], origins: permissions.origins ?? [] })
        })
        return answer.response === 0
      }
    })
    instances.set(profileId, instance)
    const existing = getTabManagers().flatMap((manager) => manager.listRuntimes().map((item) => ({ manager, item })))
    for (const { manager, item } of existing) {
      const record = manager.getRecord(item.tabId)
      if (!record || record.profileId !== profileId || !item.webContents || item.webContents.isDestroyed()) {
        continue
      }
      const tabWindow = manager.getWindowOfTab(item.tabId)
      if (!tabWindow || tabWindow.isDestroyed()) {
        continue
      }
      try {
        withSuppressedTabSelection(() => {
          instance.addTab(item.webContents!, tabWindow)
          if (manager.getActiveTabIdForWindow(tabWindow.id) === item.tabId) {
            instance.selectTab(item.webContents!)
          }
        })
      } catch {
        // The tab may be closing.
      }
    }
  } catch (error) {
    console.error('[pola] extensions not initialized', error)
  }
}

export function setupProfile(profileId: string, profileSession: Session): void {
  if (startedProfiles.has(profileId)) {
    return
  }
  startedProfiles.add(profileId)
  const ready = (async () => {
    try {
      await new Promise<void>((resolve) => setImmediate(resolve))
      fs.mkdirSync(extensionsStoreDir(), { recursive: true })
      registerCompatScripts(profileSession)
      profileSession.extensions.on('extension-loaded', (_event, extension) => {
        hooks?.onLoaded(profileId, extension)
      })
      profileSession.extensions.on('extension-unloaded', (_event, extension) => {
        const key = `${profileId}:${extension.id}`
        if (expectedUnloads.has(key)) {
          expectedUnloads.delete(key)
          notifyExtensions()
          return
        }
        hooks?.onUnexpectedUnload(profileId, extension.id)
      })
      await createChromeExtensions(profileId, profileSession)
      confinePreloadScript(profileSession, 'crx-mv2-preload', EXTENSION_PRELOAD_GLOBS)
      const { installChromeWebStore } = await loadChromeWebStoreModule()
      await installChromeWebStore({
        session: profileSession,
        extensionsPath: extensionsStoreDir(),
        loadExtensions: false,
        autoUpdate: false,
        beforeInstall: async (details) => {
          if (!hooks) {
            return { action: 'deny' }
          }
          return hooks.beforeInstall(
            { id: details.id, localizedName: details.localizedName, icon: details.icon },
            profileId
          )
        }
      })
      confinePreloadScript(profileSession, 'electron-chrome-web-store', WEBSTORE_PRELOAD_GLOBS)
      await ensureIdentityReady(profileId)
      const loads: Promise<unknown>[] = []
      for (const item of getExtensionItems()) {
        if (!isEnabledIn(item, profileId)) {
          continue
        }
        if (!fs.existsSync(item.path)) {
          continue
        }
        loads.push(loadExtensionInSession(profileId, item).catch(() => undefined))
      }
      await Promise.allSettled(loads)
    } catch (error) {
      console.error('[pola] Chrome Web Store not initialized', error)
    } finally {
      setupDone.add(profileId)
      notifyExtensions()
    }
  })()
  setupPromises.set(profileId, ready)
}

export function startExtensionRuntime(): void {
  // Hooks are bound to the manager they serve, so they never depend on the window context of the caller.
  const makeHooks = (manager: TabOwner['manager']): import('@/features/tabs/main').TabHooks => ({

    onTabCreated: (tabId, webContents) => {
      setImmediate(() => {
        const record = manager.getRecord(tabId)
        if (!record || manager.getWebContents(tabId) !== webContents || webContents.isDestroyed()) {
          return
        }
        const instance = instances.get(record.profileId)
        const window = getMainWindow()
        if (instance && window && !window.isDestroyed()) {
          try {
            withSuppressedTabSelection(() => {
              const activeId = manager.getActiveTabId()
              let activeContents: Electron.WebContents | null = null
              if (activeId && activeId !== tabId && manager.getProfileOfTab(activeId) === record.profileId) {
                activeContents = manager.getWebContents(activeId)
              }
              if (activeContents) {
                instance.addTab(activeContents, window)
              }
              instance.addTab(webContents, window)
              if (activeContents) {
                instance.selectTab(activeContents)
              }
            })
          } catch {
            // The tab may be closing.
          }
        }
      })
    },
    onTabSelected: (tabId, webContents) => {
      const record = manager.getRecord(tabId)
      if (!record) {
        return
      }
      const instance = instances.get(record.profileId)
      if (instance) {
        try {
          // Pola announces the tab: the library's selectTab callback must not bounce it back as an extension request.
          withSuppressedTabSelection(() => instance.selectTab(webContents))
        } catch {
          return
        }
      }
    },
    onTabRemoved: (tabId, webContents) => {
      const record = manager.getRecord(tabId)
      if (!record) {
        return
      }
      const instance = instances.get(record.profileId)
      if (instance) {
        try {
          instance.removeTab(webContents)
        } catch {
          return
        }
      }
    },
    onTabMoved: (_tabId, webContents, window) => {
      const record = manager.getRecord(_tabId)
      if (!record) {
        return
      }
      const instance = instances.get(record.profileId) as
        | (ElectronChromeExtensionsType & { moveTab?: (tab: Electron.WebContents, window: Electron.BaseWindow) => void })
        | undefined
      if (instance?.moveTab) {
        try {
          instance.moveTab(webContents, window)
        } catch {
          // extension tab may be closing
        }
      }
    },
    getContextMenuItems: (webContents, params) => {
      const mod = chromeExtensionsModule
      if (!mod) {
        return []
      }
      for (const instance of instances.values()) {
        if (mod.ElectronChromeExtensions.fromSession(webContents.session) === instance) {
          try {
            return instance.getContextMenuItems(webContents, params)
          } catch {
            return []
          }
        }
      }
      return []
    }
  })
  for (const manager of getTabManagers()) {
    manager.setHooks(makeHooks(manager))
  }
  onTabManagerCreated((manager) => {
    manager.setHooks(makeHooks(manager))
  })
  notifyExtensions()
}
