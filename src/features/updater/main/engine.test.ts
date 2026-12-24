import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const electronState = vi.hoisted(() => ({
  dir: '',
  packaged: false,
  opened: [] as string[]
}))

vi.mock('electron', () => ({
  app: {
    getPath: () => electronState.dir,
    get isPackaged() {
      return electronState.packaged
    },
    getVersion: () => '1.0.1'
  },
  shell: {
    openExternal: async (url: string) => {
      electronState.opened.push(url)
    }
  }
}))

vi.mock('./platform', () => ({ updaterPlatform: 'darwin' }))

import { z } from 'zod'
import { CommandRegistry } from '@/shared/main/commands'
import type { FeatureContext } from '@/shared/main/feature'
import {
  buildUpdaterView,
  clearUpdaterTestState,
  registerUpdater,
  setUpdaterCapabilityOverride,
  setUpdaterTransport
} from './index'
import type { FetchLike } from './feed'

const keys = (() => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const der = Buffer.from(publicKey.export({ format: 'der', type: 'spki' }))
  return { publicKey: der.subarray(-32).toString('base64'), privateKey }
})()

const feedUrl = 'https://updates.example.test/v1/mac-arm64/latest.json'

interface ManifestOverrides {
  version?: string
  buildVersion?: number
  minMacOS?: string
  rolloutPercent?: number
}

function manifestFor(overrides: ManifestOverrides = {}) {
  return {
    schemaVersion: 1,
    channel: 'stable',
    version: overrides.version ?? '1.0.2',
    buildVersion: overrides.buildVersion ?? 1012,
    releasedAt: '2026-12-28T10:00:00Z',
    minMacOS: overrides.minMacOS ?? '13.0',
    minWindows: '10.0.19041',
    rolloutPercent: overrides.rolloutPercent ?? 100,
    notes: ['Notice when a new version is available', 'Faster tab restoration on startup'],
    notesUrl: 'https://polabrowser.com/changelog',
    downloadPageUrl: 'https://polabrowser.com/download'
  }
}

function envelopeFor(manifest: unknown, privateKey: KeyObject = keys.privateKey): string {
  const bytes = Buffer.from(JSON.stringify(manifest), 'utf8')
  const signature = sign(null, bytes, privateKey).toString('base64')
  return JSON.stringify({ format: 'pola-update-envelope-v1', payload: bytes.toString('base64'), signature })
}

function makeCtx(): FeatureContext {
  return {
    store: {},
    commands: new CommandRegistry(),
    events: {},
    layout: {},
    view: { register: () => undefined, setBase: () => undefined, build: () => ({}) },
    ui: { notify: () => undefined, push: () => undefined },
    log: () => undefined,
    version: '1.0.1'
  } as unknown as FeatureContext
}

interface TransportOptions {
  manifest?: unknown
  feedStatus?: number
  failFeed?: boolean
  rawFeed?: string
}

function makeTransport(options: TransportOptions = {}): { fetchImpl: FetchLike; calls: string[] } {
  const calls: string[] = []
  const fetchImpl: FetchLike = async (input) => {
    const url = String(input)
    calls.push(url)
    if (url === feedUrl) {
      if (options.failFeed) {
        throw new Error('offline')
      }
      if (options.rawFeed !== undefined) {
        return new Response(options.rawFeed, { status: 200 })
      }
      const status = options.feedStatus ?? 200
      if (status !== 200) {
        return new Response('{}', { status })
      }
      return new Response(envelopeFor(options.manifest ?? manifestFor()), { status: 200 })
    }
    return new Response('', { status: 404 })
  }
  return { fetchImpl, calls }
}

const savedEnv = {
  feed: process.env.POLA_UPDATE_FEED_URL,
  key: process.env.POLA_UPDATE_PUBLIC_KEY,
  build: process.env.POLA_BUILD_VERSION
}

function setSystemVersion(value: string): void {
  ;(process as unknown as { getSystemVersion?: () => string }).getSystemVersion = () => value
}

function restoreSystemVersion(): void {
  delete (process as unknown as { getSystemVersion?: () => string }).getSystemVersion
}

describe('updater engine', () => {
  let ctx: FeatureContext
  let dir: string

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-updater-'))
    electronState.dir = dir
    electronState.packaged = false
    electronState.opened = []
    process.env.POLA_UPDATE_FEED_URL = feedUrl
    process.env.POLA_UPDATE_PUBLIC_KEY = keys.publicKey
    process.env.POLA_BUILD_VERSION = '1010'
    setSystemVersion('14.5.0')
    ctx = makeCtx()
    registerUpdater(ctx)
    setUpdaterCapabilityOverride('ready')
  })

  afterEach(() => {
    clearUpdaterTestState()
    restoreSystemVersion()
    if (savedEnv.feed === undefined) {
      delete process.env.POLA_UPDATE_FEED_URL
    } else {
      process.env.POLA_UPDATE_FEED_URL = savedEnv.feed
    }
    if (savedEnv.key === undefined) {
      delete process.env.POLA_UPDATE_PUBLIC_KEY
    } else {
      process.env.POLA_UPDATE_PUBLIC_KEY = savedEnv.key
    }
    if (savedEnv.build === undefined) {
      delete process.env.POLA_BUILD_VERSION
    } else {
      process.env.POLA_BUILD_VERSION = savedEnv.build
    }
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('starts idle with defaults and persists updater.json', () => {
    const view = buildUpdaterView()
    expect(view.capability).toBe('ready')
    expect(view.status).toBe('idle')
    expect(view.autoCheck).toBe(true)
    expect(view.currentVersion).toBe('1.0.1')
    const text = fs.readFileSync(path.join(dir, 'updater.json'), 'utf8')
    expect(text).toContain('rolloutBucket')
    expect(text).toContain('"channel":"stable"')
  })

  it('reports up to date on an interactive check', async () => {
    const { fetchImpl } = makeTransport({ manifest: manifestFor({ version: '1.0.1', buildVersion: 1010 }) })
    setUpdaterTransport(fetchImpl)
    const result = await ctx.commands.execute('updater.check', { interactive: true }, { source: 'ui' })
    expect(result.ok).toBe(true)
    const view = buildUpdaterView()
    expect(view.status).toBe('up_to_date')
    expect(view.lastCheckedAt).not.toBeNull()
    expect(view.release).toBeNull()
  })

  it('skips a version in background checks but not in interactive ones', async () => {
    setUpdaterTransport(makeTransport().fetchImpl)
    await ctx.commands.execute('updater.skipVersion', { version: '1.0.2' }, { source: 'ui' })
    expect(buildUpdaterView().skippedVersion).toBe('1.0.2')
    await ctx.commands.execute('updater.check', undefined, { source: 'ui' })
    expect(buildUpdaterView().status).toBe('up_to_date')
    await ctx.commands.execute('updater.check', { interactive: true }, { source: 'ui' })
    expect(buildUpdaterView().status).toBe('available')
  })

  it('reports incompatible_os when the system is older than minMacOS', async () => {
    setSystemVersion('12.7')
    setUpdaterTransport(makeTransport({ manifest: manifestFor({ minMacOS: '13.0' }) }).fetchImpl)
    await ctx.commands.execute('updater.check', { interactive: true }, { source: 'ui' })
    const view = buildUpdaterView()
    expect(view.status).toBe('incompatible_os')
    expect(view.release?.minMacOS).toBe('13.0')
  })

  it('keeps background failures silent and surfaces interactive failures', async () => {
    setUpdaterTransport(makeTransport({ failFeed: true }).fetchImpl)
    const background = await ctx.commands.execute('updater.check', undefined, { source: 'ui' })
    expect(background.ok).toBe(true)
    let view = buildUpdaterView()
    expect(view.status).toBe('idle')
    expect(view.errorMessage).toBeNull()

    const interactive = await ctx.commands.execute('updater.check', { interactive: true }, { source: 'ui' })
    expect(interactive.ok).toBe(true)
    view = buildUpdaterView()
    expect(view.status).toBe('error')
    expect(view.errorMessage).toContain('could not reach the update server')
  })

  it('rejects a manifest with an invalid signature', async () => {
    const forged = envelopeFor(manifestFor({ version: '9.0.0' }), (() => {
      const pair = generateKeyPairSync('ed25519')
      return pair.privateKey
    })())
    setUpdaterTransport(makeTransport({ rawFeed: forged }).fetchImpl)
    await ctx.commands.execute('updater.check', { interactive: true }, { source: 'ui' })
    const view = buildUpdaterView()
    expect(view.status).toBe('error')
    expect(view.errorMessage).toContain('signature')
  })

  it('persists settings, dismissal and opens the right links', async () => {
    setUpdaterTransport(makeTransport({ manifest: manifestFor({ version: '1.0.1', buildVersion: 1010 }) }).fetchImpl)
    const settings = await ctx.commands.execute('updater.setSettings', { autoCheck: false }, { source: 'ui' })
    expect(settings.ok).toBe(true)
    let view = buildUpdaterView()
    expect(view.autoCheck).toBe(false)
    expect(fs.readFileSync(path.join(dir, 'updater.json'), 'utf8')).toContain('"autoCheck":false')

    await ctx.commands.execute('updater.dismiss', undefined, { source: 'ui' })
    view = buildUpdaterView()
    expect(view.dismissedVersion).toBeNull()

    await ctx.commands.execute('updater.openDownloadPage', undefined, { source: 'ui' })
    expect(electronState.opened).toEqual(['https://polabrowser.com/download'])
  })

  it('reports an available release without downloading anything', async () => {
    const { fetchImpl, calls } = makeTransport()
    setUpdaterTransport(fetchImpl)
    await ctx.commands.execute('updater.check', undefined, { source: 'ui' })
    const view = buildUpdaterView()
    expect(view.status).toBe('available')
    expect(view.release?.version).toBe('1.0.2')
    expect(view.release?.notes).toHaveLength(2)
    expect(calls).toEqual([feedUrl])
  })

  it('opens Settings when checking from the menu or a shortcut, even during a background check', async () => {
    const sections: string[] = []
    ctx.commands.register({
      id: 'shell.openSettings',
      title: 'Open settings',
      category: 'Pola',
      schema: z.object({ section: z.string() }),
      run: ({ section }) => sections.push(section)
    })
    setUpdaterTransport(makeTransport().fetchImpl)
    const background = ctx.commands.execute('updater.check', undefined, { source: 'ui' })
    expect(sections).toEqual([])
    const fromMenu = ctx.commands.execute('updater.check', undefined, { source: 'menu' })
    const fromShortcut = ctx.commands.execute('updater.check', undefined, { source: 'keybinding' })
    await Promise.all([background, fromMenu, fromShortcut])
    expect(sections).toEqual(['about', 'about'])
  })

  it('opens the download page in a Pola tab and closes Settings', async () => {
    const opened: string[] = []
    let settingsClosed = false
    ctx.commands.register({
      id: 'tabs.create',
      title: 'New tab',
      category: 'Tabs',
      schema: z.object({ url: z.string() }),
      run: ({ url }) => opened.push(url)
    })
    ctx.commands.register({
      id: 'shell.closeSettings',
      title: 'Close settings',
      category: 'Pola',
      schema: z.undefined(),
      run: () => {
        settingsClosed = true
      }
    })
    await ctx.commands.execute('updater.openDownloadPage', undefined, { source: 'ui' })
    expect(opened).toEqual(['https://polabrowser.com/download'])
    expect(settingsClosed).toBe(true)
    expect(electronState.opened).toEqual([])
  })

  it('keeps showing the available release when a background check fails', async () => {
    setUpdaterTransport(makeTransport().fetchImpl)
    await ctx.commands.execute('updater.check', undefined, { source: 'ui' })
    setUpdaterTransport(makeTransport({ failFeed: true }).fetchImpl)
    const check = ctx.commands.execute('updater.check', undefined, { source: 'ui' })
    expect(buildUpdaterView().status).toBe('available')
    await check
    expect(buildUpdaterView().status).toBe('available')
  })

  it('reads settings saved by versions with automatic downloads', () => {
    fs.writeFileSync(
      path.join(dir, 'updater.json'),
      fs.readFileSync(path.join(dir, 'updater.json'), 'utf8').replace('"autoCheck":true', '"autoCheck":false,"autoDownload":true')
    )
    registerUpdater(makeCtx())
    expect(buildUpdaterView().autoCheck).toBe(false)
  })

  it('supports debug previews and reset', async () => {
    await ctx.commands.execute('updater.debug.setState', { state: 'available' }, { source: 'ui' })
    let view = buildUpdaterView()
    expect(view.status).toBe('available')
    expect(view.release?.version).toBe('1.0.2')

    await ctx.commands.execute('updater.debug.setState', { state: 'self_built' }, { source: 'ui' })
    expect(buildUpdaterView().capability).toBe('self_built')

    await ctx.commands.execute('updater.debug.setState', { state: 'reset' }, { source: 'ui' })
    view = buildUpdaterView()
    expect(view.status).toBe('idle')
    expect(view.release).toBeNull()
    expect(view.capability).not.toBe('self_built')
  })
})
