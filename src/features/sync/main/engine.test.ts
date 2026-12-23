import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import zlib from 'node:zlib'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

const electronState = vi.hoisted(() => ({
  dir: '',
  dialogResponse: 0,
  dialogCalls: [] as Array<{ title?: string; message?: string; detail?: string; buttons?: string[] }>,
  relaunches: 0,
  exits: 0,
  openExternal: async (_url: string): Promise<void> => undefined
}))

vi.mock('electron', () => ({
  app: {
    getPath: () => electronState.dir,
    relaunch: () => {
      electronState.relaunches += 1
    },
    exit: () => {
      electronState.exits += 1
    }
  },
  shell: { openExternal: (url: string) => electronState.openExternal(url) },
  safeStorage: {
    isEncryptionAvailable: () => false,
    encryptString: () => Buffer.from(''),
    decryptString: () => ''
  },
  dialog: {
    showMessageBox: async (windowOrOptions: unknown, maybeOptions?: unknown) => {
      const options = (maybeOptions ?? windowOrOptions) as {
        title?: string
        message?: string
        detail?: string
        buttons?: string[]
      }
      electronState.dialogCalls.push(options)
      return { response: electronState.dialogResponse, checkboxChecked: false }
    }
  }
}))

import { CommandRegistry } from '@/shared/main/commands'
import type { FeatureContext } from '@/shared/main/feature'
import { Store } from '@/shared/main/store'
import type { SyncEnvelope } from '../shared/types'
import { buildSyncView, runSync } from './engine'
import { contentHash, decodeEnvelope, encodeEnvelope, buildLocalEnvelope } from './payload'
import {
  clearSyncTestState,
  flushSyncBeforeQuit,
  registerSync,
  setSyncAuthState,
  setSyncTransport,
  startSync,
  stopSync
} from './index'

interface FakeRemoteFile {
  id: string
  bytes: Buffer
  modifiedAt: number
}

const fakeDrive = {
  folderId: null as string | null,
  file: null as FakeRemoteFile | null,
  nextModified: 1000,
  uploads: [] as Buffer[],
  fail: false
}

function resetFakeDrive(): void {
  fakeDrive.folderId = null
  fakeDrive.file = null
  fakeDrive.nextModified = 1000
  fakeDrive.uploads = []
  fakeDrive.fail = false
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

function extractUploadedBytes(body: Buffer): Buffer {
  const marker = Buffer.from('Content-Type: application/gzip\r\n\r\n')
  const start = body.indexOf(marker) + marker.length
  const tail = Buffer.from('\r\n---------pola-sync-boundary--\r\n')
  return body.subarray(start, body.length - tail.length)
}

function fakeFetch(): typeof fetch {
  return (async (input: string | URL | Request, init?: RequestInit) => {
    if (fakeDrive.fail) {
      throw new TypeError('fetch failed')
    }
    const url = String(input)
    const method = init?.method ?? 'GET'
    if (method === 'PATCH' && url.includes('/upload/drive/v3/files/')) {
      const bytes = Buffer.from(init?.body as Uint8Array)
      fakeDrive.uploads.push(bytes)
      fakeDrive.file = { id: 'file-1', bytes, modifiedAt: fakeDrive.nextModified++ }
      return jsonResponse({
        id: 'file-1',
        name: 'pola-sync.json.gz',
        mimeType: 'application/gzip',
        modifiedTime: new Date(fakeDrive.file.modifiedAt).toISOString()
      })
    }
    if (method === 'POST' && url.includes('/upload/drive/v3/files?')) {
      const bytes = extractUploadedBytes(Buffer.from(init?.body as Uint8Array))
      fakeDrive.uploads.push(bytes)
      fakeDrive.file = { id: 'file-1', bytes, modifiedAt: fakeDrive.nextModified++ }
      return jsonResponse({
        id: 'file-1',
        name: 'pola-sync.json.gz',
        mimeType: 'application/gzip',
        modifiedTime: new Date(fakeDrive.file.modifiedAt).toISOString()
      })
    }
    if (method === 'POST' && url.includes('/drive/v3/files?')) {
      fakeDrive.folderId = 'folder-1'
      return jsonResponse({
        id: 'folder-1',
        name: 'Pola',
        mimeType: 'application/vnd.google-apps.folder',
        createdTime: '2026-01-01T00:00:00.000Z',
        modifiedTime: '2026-01-01T00:00:00.000Z'
      })
    }
    if (url.includes('alt=media')) {
      if (!fakeDrive.file) {
        return jsonResponse({ error: 'not found' }, 404)
      }
      return new Response(new Uint8Array(fakeDrive.file.bytes), { status: 200 })
    }
    const decoded = decodeURIComponent(url)
    if (decoded.includes("mimeType='application/vnd.google-apps.folder'")) {
      if (!fakeDrive.folderId) {
        return jsonResponse({ files: [] })
      }
      return jsonResponse({
        files: [
          {
            id: fakeDrive.folderId,
            name: 'Pola',
            mimeType: 'application/vnd.google-apps.folder',
            createdTime: '2026-01-01T00:00:00.000Z',
            modifiedTime: '2026-01-01T00:00:00.000Z'
          }
        ]
      })
    }
    if (!fakeDrive.file) {
      return jsonResponse({ files: [] })
    }
    return jsonResponse({
      files: [
        {
          id: fakeDrive.file.id,
          name: 'pola-sync.json.gz',
          mimeType: 'application/gzip',
          modifiedTime: new Date(fakeDrive.file.modifiedAt).toISOString()
        }
      ]
    })
  }) as unknown as typeof fetch
}

interface Handles {
  ctx: FeatureContext
  settingsHandle: { update: (mutate: (draft: Record<string, unknown>) => void) => void }
}

function makeCtx(dir: string): Handles {
  const store = new Store({ dir, saveDelayMs: 5 })
  store.register('profiles', {
    version: 1,
    schema: z.any(),
    createDefault: () => ({
      profiles: [{ id: 'p1', name: 'Personal', emoji: '🐸', color: 'blue', createdAt: 1 }]
    })
  })
  store.register('tabs', { version: 1, schema: z.any(), createDefault: () => ({ tabs: {} }) })
  store.register('spaces', {
    version: 1,
    schema: z.any(),
    createDefault: () => ({
      spaces: [{ id: 's1', name: 'Home', emoji: '🏠', defaultProfileId: 'p1' }],
      folders: [],
      placements: {},
      activeSpaceId: 's1',
      activeTabIdBySpace: {}
    })
  })
  store.register('themes', {
    version: 1,
    schema: z.any(),
    createDefault: () => ({ mode: 'system', lightId: 'system', darkId: 'system' })
  })
  store.register('panel', {
    version: 1,
    schema: z.any(),
    createDefault: () => ({ url: '', profileId: null, width: 400, open: false })
  })
  const settingsHandle = store.register('settings', {
    version: 1,
    schema: z.any(),
    createDefault: () => ({
      language: 'system',
      searchEngine: 'google',
      customSearchUrl: '',
      downloadDir: '/Users/me/Downloads',
      downloadPrompt: 'confirm',
      sidebarWidth: 268,
      sidebarVisible: true,
      suggestionsEnabled: true,
      statisticsEnabled: true,
      historyEnabled: true,
    })
  })
  store.load()
  const commands = new CommandRegistry()
  const ctx = {
    store,
    commands,
    events: { emit: () => undefined, on: () => () => undefined },
    layout: {},
    view: { register: () => undefined, setBase: () => undefined, build: () => ({}) },
    ui: { notify: () => undefined, push: () => undefined },
    log: () => undefined,
    version: '0.1.0'
  } as unknown as FeatureContext
  return { ctx, settingsHandle: settingsHandle as unknown as Handles['settingsHandle'] }
}

async function waitFor(check: () => boolean, timeoutMs = 3000): Promise<void> {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    if (check()) {
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error(`waitFor: condition not met: ${JSON.stringify(buildSyncView())}`)
}

const PASSPHRASE = 'test passphrase phrase'

async function setTestPassphrase(passphrase = PASSPHRASE): Promise<void> {
  const result = await handlesForCommands().ctx.commands.execute(
    'sync.setPassphrase',
    { passphrase, confirmation: passphrase },
    { source: 'ui' }
  )
  expect(result.ok).toBe(true)
}

let currentHandles: Handles | null = null

function handlesForCommands(): Handles {
  if (!currentHandles) {
    throw new Error('handles not initialized')
  }
  return currentHandles
}

function localLegacyEnvelope(): SyncEnvelope {
  const handles = handlesForCommands()
  const envelope = buildLocalEnvelope({
    dir: electronState.dir,
    listSlices: () => handles.ctx.store.listSlices(),
    readSlice: (name) => handles.ctx.store.readSlice(name),
    deviceId: 'old-device',
    deviceName: 'Old Mac',
    appVersion: '0.1.0',
    now: 1000
  })
  return envelope
}

function legacyBytes(envelope: SyncEnvelope): Buffer {
  return zlib.gzipSync(Buffer.from(JSON.stringify(envelope), 'utf8'))
}

function installLegacyRemote(envelope: SyncEnvelope, modifiedAt = 1000): void {
  fakeDrive.folderId = 'folder-1'
  fakeDrive.file = { id: 'file-1', bytes: legacyBytes(envelope), modifiedAt }
  fakeDrive.nextModified = modifiedAt + 1
}

describe('sync engine', () => {
  let handles: Handles

  beforeEach(async () => {
    electronState.dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-sync-engine-'))
    electronState.dialogResponse = 0
    electronState.dialogCalls.length = 0
    electronState.relaunches = 0
    electronState.exits = 0
    resetFakeDrive()
    fs.writeFileSync(
      path.join(electronState.dir, 'state.json'),
      JSON.stringify({ version: 1, slices: {} }),
      'utf8'
    )
    handles = makeCtx(electronState.dir)
    currentHandles = handles
    registerSync(handles.ctx)
    startSync(handles.ctx)
    await setTestPassphrase()
  })

  afterEach(() => {
    clearSyncTestState()
    stopSync()
    vi.unstubAllEnvs()
    currentHandles = null
  })

  it('signs in through the sign-in service and stays signed in while it is down', async () => {
    const serviceUrl = 'https://auth.example/api/oauth/google'
    vi.stubEnv('POLA_SYNC_AUTH_URL', serviceUrl)
    const tokenForms: Array<Record<string, string>> = []
    setSyncTransport((async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input)
      if (url === `${serviceUrl}/token`) {
        tokenForms.push(Object.fromEntries(new URLSearchParams(String(init?.body))))
        if (tokenForms.length === 1) {
          return jsonResponse({ access_token: 'access', refresh_token: 'refresh', expires_in: 0 })
        }
        return jsonResponse({ error: 'upstream_error' }, 502)
      }
      if (url.includes('userinfo')) {
        return jsonResponse({ name: 'Test User', email: 'test@example.com' })
      }
      return jsonResponse({ error: 'unauthorized' }, 401)
    }) as typeof fetch)
    electronState.openExternal = async (signInUrl) => {
      const url = new URL(signInUrl)
      expect(url.origin + url.pathname).toBe(`${serviceUrl}/authorize`)
      const callback = new URL(url.searchParams.get('redirect_uri') ?? '')
      callback.searchParams.set('code', 'code-1')
      callback.searchParams.set('state', url.searchParams.get('state') ?? '')
      await fetch(callback)
    }

    const signedIn = await handles.ctx.commands.execute('sync.signIn', undefined, { source: 'ui' })
    expect(signedIn).toMatchObject({ ok: true, result: true })
    expect(tokenForms[0]).toMatchObject({ grant_type: 'authorization_code', code: 'code-1' })

    await handles.ctx.commands.execute('sync.setEnabled', { enabled: true }, { source: 'ui' })
    await waitFor(() => buildSyncView().status === 'error')
    expect(tokenForms[1]).toEqual({ grant_type: 'refresh_token', refresh_token: 'refresh' })
    expect(buildSyncView().errorMessage).toContain('sign-in service is not available')
    expect(buildSyncView().signedIn).toBe(true)
  })

  it('uploads local data on enable and skips an unchanged sync', async () => {
    setSyncAuthState({ signedIn: true })
    setSyncTransport(fakeFetch())
    expect(buildSyncView().signedIn).toBe(true)
    const result = await handles.ctx.commands.execute('sync.setEnabled', { enabled: true }, { source: 'ui' })
    expect(result.ok).toBe(true)
    await waitFor(() => buildSyncView().status === 'success')
    expect(fakeDrive.uploads.length).toBe(1)
    const view = buildSyncView()
    expect(view.enabled).toBe(true)
    expect(view.lastSyncAt).not.toBeNull()
    expect(view.errorMessage).toBeNull()

    const again = await handles.ctx.commands.execute('sync.now', undefined, { source: 'ui' })
    expect(again.ok).toBe(true)
    await waitFor(() => buildSyncView().status === 'success')
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(fakeDrive.uploads.length).toBe(1)
  })

  it('prompts on conflict, uploads when this computer wins, and pauses auto-sync on cancel', async () => {
    setSyncAuthState({ signedIn: true })
    setSyncTransport(fakeFetch())
    await handles.ctx.commands.execute('sync.setEnabled', { enabled: true }, { source: 'ui' })
    await waitFor(() => buildSyncView().status === 'success')
    expect(fakeDrive.uploads.length).toBe(1)

    handles.settingsHandle.update((draft) => {
      draft.searchEngine = 'duckduckgo'
    })
    fakeDrive.file!.modifiedAt = 9000
    electronState.dialogResponse = 0
    await runSync('now')
    const conflictCall = electronState.dialogCalls[electronState.dialogCalls.length - 1]
    expect(conflictCall.title).toBe('Sync conflict')
    expect(conflictCall.buttons).toEqual(['Cancel', 'Use This Computer', 'Use Remote'])
    expect(conflictCall.detail).toContain(': 1 spaces, 0 tabs, 1 profiles')
    expect(buildSyncView().status).toBe('idle')
    const uploadsAfterCancel = fakeDrive.uploads.length
    await runSync('auto')
    expect(fakeDrive.uploads.length).toBe(uploadsAfterCancel)

    electronState.dialogResponse = 1
    await runSync('now')
    expect(buildSyncView().status).toBe('success')
    expect(fakeDrive.uploads.length).toBe(uploadsAfterCancel + 1)
  })

  it('downloads a remote copy when Use Remote wins and restarts Pola', async () => {
    setSyncAuthState({ signedIn: true })
    setSyncTransport(fakeFetch())
    await handles.ctx.commands.execute('sync.setEnabled', { enabled: true }, { source: 'ui' })
    await waitFor(() => buildSyncView().status === 'success')

    handles.settingsHandle.update((draft) => {
      draft.searchEngine = 'duckduckgo'
    })
    fakeDrive.file!.modifiedAt = 9000
    electronState.dialogResponse = 2
    await runSync('now')
    expect(buildSyncView().pendingRestart).toBe(true)
    expect(electronState.relaunches).toBe(1)
    expect(electronState.exits).toBe(1)
    expect(fs.existsSync(path.join(electronState.dir, 'state.pending-sync.json'))).toBe(true)
  })

  it('reports a network error without a dialog loop', async () => {
    setSyncAuthState({ signedIn: true })
    setSyncTransport(fakeFetch())
    fakeDrive.fail = true
    handles.ctx.commands.execute('sync.setEnabled', { enabled: true }, { source: 'ui' })
    await waitFor(() => buildSyncView().status === 'error')
    expect(buildSyncView().errorMessage).toBe('Could not reach Google Drive. Check your connection and try again.')
    expect(electronState.dialogCalls.length).toBe(0)
  })

  it('requires the passphrase to enable sync and validates confirmation', async () => {
    setSyncAuthState({ signedIn: true })
    const mismatch = await handles.ctx.commands.execute(
      'sync.changePassphrase',
      { passphrase: 'another phrase', confirmation: 'different phrase' },
      { source: 'ui' }
    )
    expect(mismatch.ok).toBe(false)
    await handles.ctx.commands.execute('sync.forgetPassphrase', undefined, { source: 'ui' })
    expect(buildSyncView().encryptionReady).toBe(false)
    const enable = await handles.ctx.commands.execute('sync.setEnabled', { enabled: true }, { source: 'ui' })
    expect(enable.ok).toBe(true)
    expect(enable.result).toBe(false)
    expect(buildSyncView().errorMessage).toContain('Set an encryption passphrase')
    const tooShort = await handles.ctx.commands.execute(
      'sync.setPassphrase',
      { passphrase: 'short', confirmation: 'short' },
      { source: 'ui' }
    )
    expect(tooShort.ok).toBe(false)
    const badConfirm = await handles.ctx.commands.execute(
      'sync.setPassphrase',
      { passphrase: 'long enough phrase', confirmation: 'long enough other' },
      { source: 'ui' }
    )
    expect(badConfirm.ok).toBe(false)
    expect(buildSyncView().encryptionReady).toBe(false)
  })

  it('reports a wrong passphrase without changing local or remote data', async () => {
    setSyncAuthState({ signedIn: true })
    setSyncTransport(fakeFetch())
    await handles.ctx.commands.execute('sync.setEnabled', { enabled: true }, { source: 'ui' })
    await waitFor(() => buildSyncView().status === 'success')
    expect(fakeDrive.uploads.length).toBe(1)

    await handles.ctx.commands.execute('sync.forgetPassphrase', undefined, { source: 'ui' })
    await handles.ctx.commands.execute('sync.setEnabled', { enabled: false }, { source: 'ui' })
    await handles.ctx.commands.execute(
      'sync.setPassphrase',
      { passphrase: 'wrong passphrase', confirmation: 'wrong passphrase' },
      { source: 'ui' }
    )
    await runSync('now')
    expect(buildSyncView().status).toBe('error')
    expect(buildSyncView().errorMessage).toContain('passphrase is not correct')
    expect(fakeDrive.uploads.length).toBe(1)
    expect(fs.existsSync(path.join(electronState.dir, 'state.pending-sync.json'))).toBe(false)
    expect(handles.ctx.store.readSlice('settings')?.data).toMatchObject({ searchEngine: 'google' })
  })

  it('migrates an unencrypted legacy Drive copy to an encrypted one with confirmation', async () => {
    setSyncAuthState({ signedIn: true })
    setSyncTransport(fakeFetch())
    const legacyEnvelope = localLegacyEnvelope()
    installLegacyRemote(legacyEnvelope)
    electronState.dialogResponse = 1
    await handles.ctx.commands.execute('sync.setEnabled', { enabled: true }, { source: 'ui' })
    await waitFor(() => buildSyncView().status === 'success')
    expect(electronState.dialogCalls.some((call) => call.title === 'Encrypt the Drive copy?')).toBe(true)
    expect(fakeDrive.uploads.length).toBe(1)
    const decoded = decodeEnvelope(fakeDrive.file!.bytes, handles.ctx.store.listSlices(), {
      passphrase: PASSPHRASE
    })
    expect(decoded.ok).toBe(true)
    if (decoded.ok) {
      expect(decoded.legacy).toBe(false)
      expect(decoded.envelope.contentHash).toBe(legacyEnvelope.contentHash)
    }
    expect(buildSyncView().legacyRemote).toBe(false)
  })

  it('leaves a legacy Drive copy untouched when the migration is canceled', async () => {
    setSyncAuthState({ signedIn: true })
    setSyncTransport(fakeFetch())
    const legacyEnvelope = localLegacyEnvelope()
    installLegacyRemote(legacyEnvelope)
    const originalBytes = fakeDrive.file!.bytes
    electronState.dialogResponse = 0
    await handles.ctx.commands.execute('sync.setEnabled', { enabled: true }, { source: 'ui' })
    await waitFor(() => electronState.dialogCalls.length > 0)
    await waitFor(() => buildSyncView().status === 'idle')
    expect(fakeDrive.uploads.length).toBe(0)
    expect(fakeDrive.file!.bytes).toEqual(originalBytes)
    expect(buildSyncView().legacyRemote).toBe(true)
  })

  it('warns about an unencrypted copy in the conflict dialog', async () => {
    setSyncAuthState({ signedIn: true })
    setSyncTransport(fakeFetch())
    const legacyEnvelope = localLegacyEnvelope()
    legacyEnvelope.slices.settings = {
      v: 1,
      data: { ...(legacyEnvelope.slices.settings.data as Record<string, unknown>), searchEngine: 'duckduckgo' }
    }
    legacyEnvelope.contentHash = contentHash(legacyEnvelope.slices, legacyEnvelope.files)
    installLegacyRemote(legacyEnvelope, 9000)
    electronState.dialogResponse = 0
    await handles.ctx.commands.execute('sync.setEnabled', { enabled: true }, { source: 'ui' })
    await waitFor(() => electronState.dialogCalls.length > 0)
    const conflictCall = electronState.dialogCalls.find((call) => call.title === 'Sync conflict')
    expect(conflictCall?.detail).toContain('not encrypted yet')
    expect(fakeDrive.uploads.length).toBe(0)
  })

  it('re-encrypts the Drive copy when the passphrase changes', async () => {
    setSyncAuthState({ signedIn: true })
    setSyncTransport(fakeFetch())
    await handles.ctx.commands.execute('sync.setEnabled', { enabled: true }, { source: 'ui' })
    await waitFor(() => buildSyncView().status === 'success')
    expect(fakeDrive.uploads.length).toBe(1)

    const changed = await handles.ctx.commands.execute(
      'sync.changePassphrase',
      { passphrase: 'brand new passphrase', confirmation: 'brand new passphrase' },
      { source: 'ui' }
    )
    expect(changed.ok).toBe(true)
    expect(fakeDrive.uploads.length).toBe(2)
    const newDecoded = decodeEnvelope(fakeDrive.file!.bytes, handles.ctx.store.listSlices(), {
      passphrase: 'brand new passphrase'
    })
    expect(newDecoded.ok).toBe(true)
    if (newDecoded.ok) {
      expect(newDecoded.legacy).toBe(false)
    }
    const oldDecoded = decodeEnvelope(fakeDrive.file!.bytes, handles.ctx.store.listSlices(), {
      passphrase: PASSPHRASE
    })
    expect(oldDecoded.ok).toBe(false)
    if (!oldDecoded.ok) {
      expect(oldDecoded.code).toBe('wrongPassphrase')
    }
    await handles.ctx.commands.execute('sync.now', undefined, { source: 'ui' })
    await waitFor(() => buildSyncView().status === 'success')
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(fakeDrive.uploads.length).toBe(2)
  })

  it('keeps the old passphrase and does not overwrite the Drive copy when the change is rejected', async () => {
    setSyncAuthState({ signedIn: true })
    setSyncTransport(fakeFetch())
    await handles.ctx.commands.execute('sync.setEnabled', { enabled: true }, { source: 'ui' })
    await waitFor(() => buildSyncView().status === 'success')
    const before = fakeDrive.file!.bytes
    const rejected = await handles.ctx.commands.execute(
      'sync.changePassphrase',
      { passphrase: 'must be long', confirmation: 'must be wrong' },
      { source: 'ui' }
    )
    expect(rejected.ok).toBe(false)
    expect(fakeDrive.file!.bytes).toEqual(before)
    const decoded = decodeEnvelope(fakeDrive.file!.bytes, handles.ctx.store.listSlices(), {
      passphrase: PASSPHRASE
    })
    expect(decoded.ok).toBe(true)
  })

  it('uploads the same encrypted format that another device can read with the same passphrase', async () => {
    setSyncAuthState({ signedIn: true })
    setSyncTransport(fakeFetch())
    await handles.ctx.commands.execute('sync.setEnabled', { enabled: true }, { source: 'ui' })
    await waitFor(() => buildSyncView().status === 'success')
    const bytes = encodeEnvelope(localLegacyEnvelope(), PASSPHRASE)
    const decoded = decodeEnvelope(bytes, handles.ctx.store.listSlices(), { passphrase: PASSPHRASE })
    expect(decoded.ok).toBe(true)
  })

  it('flushes on quit without dialogs and stops at a conflict', async () => {
    setSyncAuthState({ signedIn: true })
    setSyncTransport(fakeFetch())
    await handles.ctx.commands.execute('sync.setEnabled', { enabled: true }, { source: 'ui' })
    await waitFor(() => buildSyncView().status === 'success')
    handles.settingsHandle.update((draft) => {
      draft.searchEngine = 'duckduckgo'
    })
    fakeDrive.file!.modifiedAt = 9000
    electronState.dialogResponse = 1
    await flushSyncBeforeQuit()
    expect(buildSyncView().status).toBe('conflict')
    expect(electronState.dialogCalls.length).toBe(0)
    expect(fakeDrive.uploads.length).toBe(1)
  })
})
