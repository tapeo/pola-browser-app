import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

const electronState = vi.hoisted(() => ({
  dir: '',
  dialogResponse: 0,
  dialogCalls: [] as Array<{ title?: string; message?: string; detail?: string; buttons?: string[] }>,
  relaunches: 0,
  exits: 0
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
  shell: { openExternal: async () => undefined },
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
import { buildSyncView, runSync } from './engine'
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
      historyEnabled: true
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

describe('sync engine', () => {
  let handles: Handles

  beforeEach(() => {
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
    registerSync(handles.ctx)
    startSync(handles.ctx)
  })

  afterEach(() => {
    clearSyncTestState()
    stopSync()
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
