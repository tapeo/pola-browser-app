import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { afterEach, describe, expect, it, vi } from 'vitest'

const electronState = vi.hoisted(() => ({
  dialogResponse: 0,
  dialogCalls: [] as Array<{ message?: string; detail?: string; buttons?: string[] }>
}))

vi.mock('electron', () => ({
  dialog: {
    showMessageBox: async (windowOrOptions: unknown, maybeOptions?: unknown) => {
      const options = (maybeOptions ?? windowOrOptions) as { message?: string; detail?: string; buttons?: string[] }
      electronState.dialogCalls.push(options)
      return { response: electronState.dialogResponse, checkboxChecked: false }
    }
  },
  systemPreferences: {
    askForMediaAccess: async () => true
  },
  desktopCapturer: {
    getSources: async () => []
  }
}))

import type { Session } from 'electron'

import { CommandRegistry } from '@/shared/main/commands'
import { EventBus } from '@/shared/main/events'
import type { FeatureContext } from '@/shared/main/feature'
import { SiteSettingsRegistry, type SiteSettingsTarget } from '@/shared/main/site-settings'
import { Store } from '@/shared/main/store'

import { registerPermissions } from './index'

type CheckHandler = (webContents: FakeWebContents | null, permission: string, requestingOrigin: string, details: unknown) => boolean
type RequestHandler = (webContents: FakeWebContents, permission: string, callback: (granted: boolean) => void, details: unknown) => void

interface FakeWebContents {
  getURL(): string
  isDestroyed(): boolean
}

interface FakeSessionHandlers {
  check?: CheckHandler
  request?: RequestHandler
}

interface Registered {
  dir: string
  store: Store
  events: EventBus
  registry: SiteSettingsRegistry
  ctx: FeatureContext
}

const tempDirs: string[] = []

function createDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-permissions-'))
  tempDirs.push(dir)
  return dir
}

function createContext(store: Store): { ctx: FeatureContext; events: EventBus; registry: SiteSettingsRegistry } {
  const events = new EventBus()
  const registry = new SiteSettingsRegistry()
  const ctx = {
    store,
    events,
    siteSettings: registry,
    commands: new CommandRegistry(),
    view: { register() {} },
    layout: {},
    ui: { notify() {}, push() {} },
    log() {},
    version: 'test'
  } as unknown as FeatureContext
  return { ctx, events, registry }
}

function registerWithStore(dir: string): Registered {
  const store = new Store({ dir })
  const { ctx, events, registry } = createContext(store)
  registerPermissions(ctx)
  store.load()
  return { dir, store, events, registry, ctx }
}

function attachSession(events: EventBus, profileId: string): FakeSessionHandlers {
  const handlers: FakeSessionHandlers = {}
  const session = {
    setPermissionCheckHandler: (handler: CheckHandler) => {
      handlers.check = handler
    },
    setPermissionRequestHandler: (handler: RequestHandler) => {
      handlers.request = handler
    },
    setDisplayMediaRequestHandler: () => undefined
  } as unknown as Session
  events.emit('profile.session-created', { profileId, session })
  return handlers
}

function fakeWebContents(url: string): FakeWebContents {
  return {
    getURL: () => url,
    isDestroyed: () => false
  }
}

function requestPermission(
  handlers: FakeSessionHandlers,
  permission: string,
  details: unknown,
  pageUrl = 'https://meet.google.com/abc-defg-hij'
): Promise<boolean> {
  return new Promise((resolve, reject) => {
    if (!handlers.request) {
      reject(new Error('request handler missing'))
      return
    }
    handlers.request(fakeWebContents(pageUrl), permission, (granted) => resolve(granted), details)
  })
}

function target(overrides?: Partial<SiteSettingsTarget>): SiteSettingsTarget {
  const base: SiteSettingsTarget = {
    tabId: 'tab_1',
    url: 'https://meet.google.com/abc-defg-hij',
    origin: 'https://meet.google.com',
    host: 'meet.google.com',
    profileId: 'pr_1',
    privateProfile: false
  }
  return { ...base, ...overrides }
}

function permissionsRows(registry: SiteSettingsRegistry, input: SiteSettingsTarget): Record<string, unknown> {
  const section = registry.sections(input).find((item) => item.id === 'permissions')
  const rows: Record<string, unknown> = {}
  for (const row of section?.rows ?? []) {
    rows[row.id] = row.value
  }
  return rows
}

afterEach(() => {
  electronState.dialogResponse = 0
  electronState.dialogCalls.length = 0
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('permissions feature', () => {
  it('remembers per-device media decisions and skips repeated prompts', async () => {
    const registered = registerWithStore(createDir())
    const handlers = attachSession(registered.events, 'pr_1')
    electronState.dialogResponse = 0

    expect(await requestPermission(handlers, 'media', { mediaTypes: ['video'] })).toBe(true)
    expect(electronState.dialogCalls.length).toBe(1)
    expect(electronState.dialogCalls[0].message).toContain('https://meet.google.com wants to use your camera')

    expect(await requestPermission(handlers, 'media', { mediaTypes: ['audio'] })).toBe(true)
    expect(electronState.dialogCalls.length).toBe(2)
    expect(electronState.dialogCalls[1].message).toContain('your microphone')

    expect(await requestPermission(handlers, 'media', { mediaTypes: ['audio', 'video'] })).toBe(true)
    expect(electronState.dialogCalls.length).toBe(2)

    const wc = fakeWebContents('https://meet.google.com/abc-defg-hij')
    expect(handlers.check?.(wc, 'media', 'https://meet.google.com/', { mediaType: 'video' })).toBe(true)
    expect(handlers.check?.(wc, 'media', 'https://meet.google.com/', { mediaType: 'audio' })).toBe(true)
    expect(handlers.check?.(wc, 'media', 'https://meet.google.com/', {})).toBe(true)
    expect(handlers.check?.(wc, 'fullscreen', 'https://meet.google.com/', {})).toBe(true)
    expect(handlers.check?.(wc, 'usb', 'https://meet.google.com/', {})).toBe(false)

    electronState.dialogResponse = 1
    expect(await requestPermission(handlers, 'notifications', { requestingUrl: 'https://meet.google.com/' })).toBe(false)
    expect(electronState.dialogCalls.length).toBe(3)
    expect(await requestPermission(handlers, 'notifications', { requestingUrl: 'https://meet.google.com/' })).toBe(false)
    expect(electronState.dialogCalls.length).toBe(3)

    expect(await requestPermission(handlers, 'usb', { requestingUrl: 'https://meet.google.com/' })).toBe(false)
    expect(electronState.dialogCalls.length).toBe(3)

    expect(permissionsRows(registered.registry, target())).toEqual({
      camera: 'allow',
      microphone: 'allow',
      notifications: 'block',
      geolocation: 'ask',
      'clipboard-read': 'ask',
      'display-capture': 'ask'
    })
  })

  it('asks for screen sharing separately and remembers the decision per origin', async () => {
    const registered = registerWithStore(createDir())
    const handlers = attachSession(registered.events, 'pr_1')
    electronState.dialogResponse = 0
    expect(await requestPermission(handlers, 'display-capture', { mediaTypes: ['video'] })).toBe(true)
    expect(electronState.dialogCalls.length).toBe(1)
    expect(electronState.dialogCalls[0].message).toContain('your screen')
    expect(permissionsRows(registered.registry, target())['display-capture']).toBe('allow')
    expect(await requestPermission(handlers, 'display-capture', { mediaTypes: ['video'] })).toBe(true)
    expect(electronState.dialogCalls.length).toBe(1)

    expect(registered.registry.change(target(), 'permissions', 'display-capture', 'block')).toBe(true)
    expect(await requestPermission(handlers, 'display-capture', { mediaTypes: ['video'] })).toBe(false)
    expect(electronState.dialogCalls.length).toBe(1)
  })

  it('reads and updates decisions through the site settings provider and keeps private rules ephemeral', async () => {
    const registered = registerWithStore(createDir())
    const handlers = attachSession(registered.events, 'pr_1')
    expect(permissionsRows(registered.registry, target()).camera).toBe('ask')

    expect(registered.registry.change(target(), 'permissions', 'camera', 'allow')).toBe(true)
    expect(permissionsRows(registered.registry, target()).camera).toBe('allow')
    expect(handlers.check?.(fakeWebContents('https://meet.google.com/abc'), 'media', 'https://meet.google.com/', { mediaType: 'video' })).toBe(true)

    expect(registered.registry.change(target(), 'permissions', 'camera', 'block')).toBe(true)
    expect(permissionsRows(registered.registry, target()).camera).toBe('block')
    expect(handlers.check?.(fakeWebContents('https://meet.google.com/abc'), 'media', 'https://meet.google.com/', { mediaType: 'video' })).toBe(false)

    expect(registered.registry.change(target(), 'permissions', 'camera', 'ask')).toBe(true)
    expect(permissionsRows(registered.registry, target()).camera).toBe('ask')
    expect(registered.registry.change(target(), 'permissions', 'camera', true)).toBe(false)
    expect(registered.registry.change(target(), 'unknown', 'camera', 'allow')).toBe(false)

    const privateHandlers = attachSession(registered.events, 'private')
    electronState.dialogResponse = 0
    expect(await requestPermission(privateHandlers, 'media', { mediaTypes: ['video'] })).toBe(true)
    expect(electronState.dialogCalls[0].detail).toContain('until you close private browsing')
    expect(permissionsRows(registered.registry, target({ profileId: 'private', privateProfile: true })).camera).toBe('allow')
    const storedProfiles = Object.keys((registered.store.getEntry('permissions')?.data as { rules: Record<string, unknown> }).rules)
    expect(storedProfiles).not.toContain('private')

    registered.events.emit('profile.session-ended', { profileId: 'private' })
    expect(permissionsRows(registered.registry, target({ profileId: 'private', privateProfile: true })).camera).toBe('ask')
  })

  it('persists decisions across store reloads and migrates legacy media rules', async () => {
    const dir = createDir()
    fs.writeFileSync(
      path.join(dir, 'state.json'),
      JSON.stringify({
        version: 1,
        slices: {
          permissions: {
            v: 1,
            data: {
              rules: {
                pr_1: {
                  'https://meet.google.com': {
                    media: 'allow'
                  }
                }
              }
            }
          }
        }
      })
    )
    const registered = registerWithStore(dir)
    const handlers = attachSession(registered.events, 'pr_1')
    electronState.dialogResponse = 1

    expect(await requestPermission(handlers, 'media', { mediaTypes: ['audio', 'video'] })).toBe(true)
    expect(electronState.dialogCalls.length).toBe(0)
    expect(permissionsRows(registered.registry, target()).camera).toBe('allow')
    expect(permissionsRows(registered.registry, target()).microphone).toBe('allow')

    expect(registered.registry.change(target(), 'permissions', 'microphone', 'block')).toBe(true)
    registered.store.flush()

    const reopened = registerWithStore(dir)
    const reopenedHandlers = attachSession(reopened.events, 'pr_1')
    electronState.dialogResponse = 0
    expect(await requestPermission(reopenedHandlers, 'media', { mediaTypes: ['video'] })).toBe(true)
    expect(await requestPermission(reopenedHandlers, 'media', { mediaTypes: ['audio'] })).toBe(false)
    expect(await requestPermission(reopenedHandlers, 'media', { mediaTypes: ['audio', 'video'] })).toBe(false)
    expect(electronState.dialogCalls.length).toBe(0)
    expect(permissionsRows(reopened.registry, target())).toEqual({
      camera: 'allow',
      microphone: 'block',
      notifications: 'ask',
      geolocation: 'ask',
      'clipboard-read': 'ask',
      'display-capture': 'ask'
    })
  })
})
