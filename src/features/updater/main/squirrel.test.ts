import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const state = vi.hoisted(() => {
  const listeners = new Map<string, Set<(...args: unknown[]) => void>>()
  return {
    feedUrl: '',
    quit: 0,
    checkCalls: 0,
    add(event: string, listener: (...args: unknown[]) => void) {
      let set = listeners.get(event)
      if (!set) {
        set = new Set()
        listeners.set(event, set)
      }
      set.add(listener)
    },
    remove(event: string, listener: (...args: unknown[]) => void) {
      listeners.get(event)?.delete(listener)
    },
    emit(event: string, ...args: unknown[]) {
      for (const listener of [...(listeners.get(event) ?? [])]) {
        listener(...args)
      }
    },
    reset() {
      listeners.clear()
      this.feedUrl = ''
      this.quit = 0
      this.checkCalls = 0
    }
  }
})

vi.mock('electron', () => ({
  autoUpdater: {
    on: (event: string, listener: (...args: unknown[]) => void) => state.add(event, listener),
    once: (event: string, listener: (...args: unknown[]) => void) => {
      const wrapper = (...args: unknown[]) => {
        state.remove(event, wrapper)
        listener(...args)
      }
      state.add(event, wrapper)
    },
    removeListener: (event: string, listener: (...args: unknown[]) => void) => state.remove(event, listener),
    setFeedURL: (options: { url: string }) => {
      state.feedUrl = options.url
    },
    checkForUpdates: () => {
      state.checkCalls += 1
    },
    quitAndInstall: () => {
      state.quit += 1
    }
  }
}))

import { createSquirrelInstaller, startLocalUpdateServer } from './squirrel'
import type { UpdaterReleaseView } from '@/shared/common/types'

const release: UpdaterReleaseView = {
  version: '1.0.2',
  releasedAt: '2026-12-28T10:00:00Z',
  minMacOS: '13.0',
  notes: ['Note'],
  notesUrl: null,
  downloadPageUrl: null
}

async function waitFor(check: () => boolean, timeoutMs = 2000): Promise<void> {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    if (check()) {
      return
    }
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  throw new Error('waitFor: timeout')
}

describe('updater squirrel bridge', () => {
  let dir: string
  let zipPath: string
  let zipBytes: Buffer

  beforeEach(() => {
    state.reset()
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-update-sq-'))
    zipPath = path.join(dir, 'Pola-1.0.2-arm64-mac.zip')
    zipBytes = Buffer.from('zip-archive-bytes')
    fs.writeFileSync(zipPath, zipBytes)
  })

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('serves the feed and the zip only under the random nonce', async () => {
    const server = await startLocalUpdateServer(zipPath)
    try {
      expect(server.nonce).toHaveLength(64)
      const feedResponse = await fetch(`${server.baseUrl}/${server.nonce}/feed.json`)
      expect(feedResponse.status).toBe(200)
      const feed = (await feedResponse.json()) as { url: string }
      expect(feed.url).toBe(`${server.baseUrl}/${server.nonce}/update.zip`)

      const zipResponse = await fetch(feed.url)
      expect(zipResponse.status).toBe(200)
      expect(Buffer.from(await zipResponse.arrayBuffer())).toEqual(zipBytes)

      const denied = await fetch(`${server.baseUrl}/feed.json`)
      expect(denied.status).toBe(404)
      const wrongNonce = await fetch(`${server.baseUrl}/${'0'.repeat(64)}/update.zip`)
      expect(wrongNonce.status).toBe(404)
    } finally {
      await server.close()
    }
  })

  it('triggers autoUpdater with the local feed and resolves on update-downloaded', async () => {
    const installer = createSquirrelInstaller()
    const installPromise = installer.install(zipPath, release)
    await waitFor(() => state.feedUrl !== '')
    const feed = (await (await fetch(state.feedUrl)).json()) as { url: string }
    expect(state.feedUrl.startsWith('http://127.0.0.1:')).toBe(true)
    expect(state.checkCalls).toBe(1)
    const zipResponse = await fetch(feed.url)
    expect(zipResponse.status).toBe(200)
    state.emit('update-downloaded')
    await installPromise
    installer.quitAndInstall()
    expect(state.quit).toBe(1)
  })

  it('rejects when autoUpdater reports an error', async () => {
    const installer = createSquirrelInstaller()
    const installPromise = installer.install(zipPath, release)
    await waitFor(() => state.feedUrl !== '')
    state.emit('error', new Error('signature mismatch'))
    await expect(installPromise).rejects.toMatchObject({ code: 'install_failed' })
  })
})
