import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createHash, generateKeyPairSync, sign, type KeyObject } from 'node:crypto'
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
    getVersion: () => '1.0.1',
    isInApplicationsFolder: () => true
  },
  shell: {
    openExternal: async (url: string) => {
      electronState.opened.push(url)
    }
  },
  autoUpdater: {
    on: () => undefined,
    once: () => undefined,
    removeListener: () => undefined,
    setFeedURL: () => undefined,
    checkForUpdates: () => undefined,
    quitAndInstall: () => undefined
  }
}))

import { CommandRegistry } from '@/shared/main/commands'
import type { FeatureContext } from '@/shared/main/feature'
import {
  buildUpdaterView,
  clearUpdaterTestState,
  registerUpdater,
  setUpdaterCapabilityOverride,
  setUpdaterInstallerStub,
  setUpdaterTransport
} from './index'
import type { FetchLike } from './feed'
import type { UpdateInstaller } from './squirrel'

const keys = (() => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519')
  const der = Buffer.from(publicKey.export({ format: 'der', type: 'spki' }))
  return { publicKey: der.subarray(-32).toString('base64'), privateKey }
})()

const zipBytes = Buffer.from('pola-update-zip-bytes-content')
const zipSha = createHash('sha256').update(zipBytes).digest('hex')
const feedUrl = 'https://updates.example.test/v1/mac-arm64/latest.json'
const artifactUrl = 'https://github.com/tapeo/pola-browser-app/releases/download/v1.0.2/Pola-1.0.2-arm64-mac.zip'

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
    rolloutPercent: overrides.rolloutPercent ?? 100,
    downloadMode: 'direct',
    notes: ['Built-in automatic updates', 'Faster tab restoration on startup'],
    notesUrl: 'https://polabrowser.com/changelog',
    downloadPageUrl: 'https://polabrowser.com/download',
    artifact: { url: artifactUrl, sha256: zipSha, size: zipBytes.length }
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

async function waitFor(check: () => boolean, timeoutMs = 3000): Promise<void> {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    if (check()) {
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error('waitFor: timeout')
}

interface TransportOptions {
  manifest?: unknown
  feedStatus?: number
  artifactDelayMs?: number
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
    if (url === artifactUrl) {
      if (options.artifactDelayMs) {
        await new Promise((resolve) => setTimeout(resolve, options.artifactDelayMs))
      }
      return new Response(new Uint8Array(zipBytes), { status: 200 })
    }
    return new Response('', { status: 404 })
  }
  return { fetchImpl, calls }
}

function makeInstaller(): UpdateInstaller & { installs: Array<{ zipPath: string; version: string }>; quitCalls: number } {
  const stub = {
    installs: [] as Array<{ zipPath: string; version: string }>,
    quitCalls: 0,
    install: async (zipPath: string, release: { version: string }) => {
      stub.installs.push({ zipPath, version: release.version })
    },
    quitAndInstall: () => {
      stub.quitCalls += 1
    }
  }
  return stub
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
    expect(view.autoDownload).toBe(true)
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

  it('downloads automatically by default and prepares the install', async () => {
    const installer = makeInstaller()
    setUpdaterInstallerStub(installer)
    const { fetchImpl, calls } = makeTransport()
    setUpdaterTransport(fetchImpl)
    await ctx.commands.execute('updater.check', { interactive: true }, { source: 'ui' })
    await waitFor(() => buildUpdaterView().status === 'ready')
    const view = buildUpdaterView()
    expect(view.release?.version).toBe('1.0.2')
    expect(view.release?.notes.length).toBe(2)
    expect(installer.installs).toHaveLength(1)
    expect(installer.installs[0].version).toBe('1.0.2')
    expect(fs.existsSync(installer.installs[0].zipPath)).toBe(true)
    expect(calls).toContain(artifactUrl)

    const restart = await ctx.commands.execute('updater.installAndRestart', undefined, { source: 'ui' })
    expect(restart.ok).toBe(true)
    expect(installer.quitCalls).toBe(1)
  })

  it('stops at available when auto-download is off and downloads on demand', async () => {
    const installer = makeInstaller()
    setUpdaterInstallerStub(installer)
    const { fetchImpl } = makeTransport()
    setUpdaterTransport(fetchImpl)
    await ctx.commands.execute('updater.setSettings', { autoDownload: false }, { source: 'ui' })
    await ctx.commands.execute('updater.check', { interactive: true }, { source: 'ui' })
    expect(buildUpdaterView().status).toBe('available')
    expect(installer.installs).toHaveLength(0)
    const download = await ctx.commands.execute('updater.download', undefined, { source: 'ui' })
    expect(download.ok).toBe(true)
    expect(buildUpdaterView().status).toBe('ready')
    expect(installer.installs).toHaveLength(1)
  })

  it('skips a version in background checks but not in interactive ones', async () => {
    const installer = makeInstaller()
    setUpdaterInstallerStub(installer)
    setUpdaterTransport(makeTransport().fetchImpl)
    await ctx.commands.execute('updater.setSettings', { autoDownload: false }, { source: 'ui' })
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
    await ctx.commands.execute('updater.setSettings', { autoDownload: false }, { source: 'ui' })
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

  it('cancels a download and returns to available', async () => {
    const installer = makeInstaller()
    setUpdaterInstallerStub(installer)
    setUpdaterTransport(makeTransport({ artifactDelayMs: 30 }).fetchImpl)
    await ctx.commands.execute('updater.setSettings', { autoDownload: false }, { source: 'ui' })
    await ctx.commands.execute('updater.check', { interactive: true }, { source: 'ui' })
    expect(buildUpdaterView().status).toBe('available')
    const downloadPromise = ctx.commands.execute('updater.download', undefined, { source: 'ui' })
    ctx.commands.execute('updater.cancelDownload', undefined, { source: 'ui' })
    await downloadPromise
    const view = buildUpdaterView()
    expect(view.status).toBe('available')
    expect(view.errorMessage).toBeNull()
    expect(installer.installs).toHaveLength(0)
  })

  it('persists settings, dismissal and opens the right links', async () => {
    setUpdaterTransport(makeTransport({ manifest: manifestFor({ version: '1.0.1', buildVersion: 1010 }) }).fetchImpl)
    const settings = await ctx.commands.execute('updater.setSettings', { autoCheck: false, autoDownload: false }, { source: 'ui' })
    expect(settings.ok).toBe(true)
    let view = buildUpdaterView()
    expect(view.autoCheck).toBe(false)
    expect(view.autoDownload).toBe(false)
    expect(fs.readFileSync(path.join(dir, 'updater.json'), 'utf8')).toContain('"autoCheck":false')

    await ctx.commands.execute('updater.dismiss', undefined, { source: 'ui' })
    view = buildUpdaterView()
    expect(view.dismissedVersion).toBeNull()

    await ctx.commands.execute('updater.openDownloadPage', undefined, { source: 'ui' })
    await ctx.commands.execute('updater.openReleaseNotes', undefined, { source: 'ui' })
    expect(electronState.opened).toContain('https://polabrowser.com/download')
  })

  it('supports debug previews and reset', async () => {
    await ctx.commands.execute('updater.debug.setState', { state: 'available' }, { source: 'ui' })
    let view = buildUpdaterView()
    expect(view.status).toBe('available')
    expect(view.release?.version).toBe('1.0.2')

    await ctx.commands.execute('updater.debug.setState', { state: 'downloading' }, { source: 'ui' })
    expect(buildUpdaterView().progress).toBe(42)

    await ctx.commands.execute('updater.debug.setState', { state: 'not_in_applications' }, { source: 'ui' })
    expect(buildUpdaterView().capability).toBe('not_in_applications')

    await ctx.commands.execute('updater.debug.setState', { state: 'reset' }, { source: 'ui' })
    view = buildUpdaterView()
    expect(view.status).toBe('idle')
    expect(view.release).toBeNull()
    expect(view.capability).not.toBe('not_in_applications')
  })

  it('rejects installAndRestart when no update is ready', async () => {
    const result = await ctx.commands.execute('updater.installAndRestart', undefined, { source: 'ui' })
    expect(result.ok).toBe(false)
  })
})
