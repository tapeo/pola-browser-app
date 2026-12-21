import { test, expect } from '@playwright/test'
import { cleanupUserData, invokeFromPage, launchApp, waitFor, waitForWindow } from '../harness/app'

async function openCloudSyncSection(app: Awaited<ReturnType<typeof launchApp>>['app'], page: Awaited<ReturnType<typeof launchApp>>['page']) {
  await invokeFromPage(page, 'shell.openSettings')
  const settingsPage = await waitForWindow(app, '/settings/index.html')
  await settingsPage.getByRole('button', { name: 'Cloud sync' }).click()
  return settingsPage
}

async function installFakeDrive(app: Awaited<ReturnType<typeof launchApp>>['app']): Promise<void> {
  await app.evaluate(() => {
    const hook = (globalThis as Record<string, unknown>).__polaE2E as {
      setSyncTransport: (fetchImpl: unknown) => void
      setSyncAuthState: (state: unknown) => void
    }
    const state: {
      folderId: string | null
      file: { id: string; bytes: Buffer; modifiedAt: number } | null
      nextModified: number
      uploads: number
    } = { folderId: null, file: null, nextModified: 1000, uploads: 0 }
    ;(globalThis as Record<string, unknown>).__syncFake = state
    const json = (body: unknown, status = 200): Response =>
      new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
    const fetchImpl = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      const isFolderQuery = decodeURIComponent(url).includes("mimeType='application/vnd.google-apps.folder'")
      if (method === 'PATCH' && url.includes('/upload/drive/v3/files/')) {
        const bytes = Buffer.from(init?.body as Uint8Array)
        state.uploads += 1
        state.file = { id: 'file-1', bytes, modifiedAt: state.nextModified++ }
        return json({
          id: 'file-1',
          name: 'pola-sync.json.gz',
          mimeType: 'application/gzip',
          modifiedTime: new Date(state.file.modifiedAt).toISOString()
        })
      }
      if (method === 'POST' && url.includes('/upload/drive/v3/files?')) {
        const raw = Buffer.from(init?.body as Uint8Array)
        const marker = Buffer.from('Content-Type: application/gzip\r\n\r\n')
        const start = raw.indexOf(marker) + marker.length
        const tail = Buffer.from('\r\n---------pola-sync-boundary--\r\n')
        const bytes = raw.subarray(start, raw.length - tail.length)
        state.uploads += 1
        state.file = { id: 'file-1', bytes, modifiedAt: state.nextModified++ }
        return json({
          id: 'file-1',
          name: 'pola-sync.json.gz',
          mimeType: 'application/gzip',
          modifiedTime: new Date(state.file.modifiedAt).toISOString()
        })
      }
      if (method === 'POST' && url.includes('/drive/v3/files?')) {
        state.folderId = 'folder-1'
        return json({
          id: 'folder-1',
          name: 'Pola',
          mimeType: 'application/vnd.google-apps.folder',
          createdTime: '2026-01-01T00:00:00.000Z',
          modifiedTime: '2026-01-01T00:00:00.000Z'
        })
      }
      if (url.includes('alt=media')) {
        if (!state.file) {
          return json({ error: 'not found' }, 404)
        }
        return new Response(new Uint8Array(state.file.bytes), { status: 200 })
      }
      if (isFolderQuery) {
        if (!state.folderId) {
          return json({ files: [] })
        }
        return json({
          files: [
            {
              id: state.folderId,
              name: 'Pola',
              mimeType: 'application/vnd.google-apps.folder',
              createdTime: '2026-01-01T00:00:00.000Z',
              modifiedTime: '2026-01-01T00:00:00.000Z'
            }
          ]
        })
      }
      if (!state.file) {
        return json({ files: [] })
      }
      return json({
        files: [
          {
            id: state.file.id,
            name: 'pola-sync.json.gz',
            mimeType: 'application/gzip',
            modifiedTime: new Date(state.file.modifiedAt).toISOString()
          }
        ]
      })
    }
    hook.setSyncAuthState({ signedIn: true })
    hook.setSyncTransport(fetchImpl)
  })
}

test('cloud sync: settings section is shown and signed out by default', async () => {
  const launched = await launchApp()
  try {
    const { app, page, view } = launched
    const settingsPage = await openCloudSyncSection(app, page)
    await expect(settingsPage.getByRole('heading', { name: 'Cloud sync' })).toBeVisible()
    await expect(settingsPage.getByRole('button', { name: 'Sign in with Google' })).toBeEnabled()
    const sync = (await view()).sync
    expect(sync).toBeTruthy()
    expect(sync?.configured).toBe(true)
    expect(sync?.signedIn).toBe(false)
    expect(sync?.enabled).toBe(false)
    expect(sync?.status).toBe('disabled')
    expect(sync?.encryptionReady).toBe(false)
    expect(sync?.legacyRemote).toBe(false)
    await expect(settingsPage.getByTestId('sync-passphrase')).toBeVisible()
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
  }
})

test('cloud sync: passphrase setup checks confirmation and can be forgotten', async () => {
  const launched = await launchApp()
  try {
    const { app, page, view } = launched
    const settingsPage = await openCloudSyncSection(app, page)
    await settingsPage.getByTestId('sync-passphrase').fill('test passphrase')
    await settingsPage.getByTestId('sync-passphrase-confirm').fill('different passphrase')
    await settingsPage.getByRole('button', { name: 'Set passphrase' }).click()
    await expect(settingsPage.getByText('The two passphrases do not match.')).toBeVisible()
    expect((await view()).sync?.encryptionReady).toBe(false)

    await settingsPage.getByTestId('sync-passphrase-confirm').fill('test passphrase')
    await settingsPage.getByRole('button', { name: 'Set passphrase' }).click()
    await waitFor(async () => (await view()).sync?.encryptionReady === true)
    await expect(settingsPage.getByRole('button', { name: 'Change passphrase' })).toBeVisible()
    await expect(settingsPage.getByTestId('sync-passphrase')).toHaveCount(0)

    await settingsPage.getByRole('button', { name: 'Forget passphrase on this device' }).click()
    await waitFor(async () => (await view()).sync?.encryptionReady === false)
    await expect(settingsPage.getByTestId('sync-passphrase')).toBeVisible()
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
  }
})

test('cloud sync: stubbed account uploads local data and resolves a conflict', async () => {
  const launched = await launchApp()
  try {
    const { app, page, view } = launched
    const settingsPage = await openCloudSyncSection(app, page)
    await installFakeDrive(app)
    await waitFor(async () => (await view()).sync?.signedIn === true)
    await expect(settingsPage.getByText('Test User')).toBeVisible()
    await expect(settingsPage.getByText('test@example.com')).toBeVisible()

    await invokeFromPage(page, 'sync.setPassphrase', {
      passphrase: 'test passphrase',
      confirmation: 'test passphrase'
    })
    await waitFor(async () => (await view()).sync?.encryptionReady === true)
    await invokeFromPage(page, 'sync.setEnabled', { enabled: true })
    await waitFor(async () => (await view()).sync?.status === 'success')
    await expect(settingsPage.getByText('Cloud sync is enabled')).toBeVisible()
    expect((await view()).sync?.lastSyncAt).not.toBeNull()
    let fakeState = (await app.evaluate(() => (globalThis as Record<string, unknown>).__syncFake)) as {
      uploads: number
      file: { modifiedAt: number } | null
    }
    expect(fakeState.uploads).toBe(1)

    await invokeFromPage(page, 'shell.updateSettings', { patch: { searchEngine: 'duckduckgo' } })
    await app.evaluate(() => {
      const state = (globalThis as Record<string, unknown>).__syncFake as { file: { modifiedAt: number } }
      state.file.modifiedAt = 900000
      const hook = (globalThis as Record<string, unknown>).__polaE2E as {
        setDialogStub: (stub: { message?: number } | null) => void
      }
      hook.setDialogStub({ message: 1 })
    })
    await invokeFromPage(page, 'sync.now')
    await waitFor(async () => {
      const calls = (await app.evaluate(() => {
        const hook = (globalThis as Record<string, unknown>).__polaE2E as {
          getDialogCalls: () => Array<{ title: string; buttons: string[] }>
        }
        return hook.getDialogCalls()
      })) as Array<{ title: string; buttons: string[] }>
      return calls.some((call) => call.title === 'Sync conflict')
    })
    const dialogCalls = (await app.evaluate(() => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as {
        getDialogCalls: () => Array<{ title: string; buttons: string[] }>
      }
      return hook.getDialogCalls()
    })) as Array<{ title: string; buttons: string[] }>
    expect(dialogCalls.find((call) => call.title === 'Sync conflict')?.buttons).toEqual([
      'Cancel',
      'Use This Computer',
      'Use Remote'
    ])
    await waitFor(async () => (await view()).sync?.status === 'success')
    fakeState = (await app.evaluate(() => (globalThis as Record<string, unknown>).__syncFake)) as {
      uploads: number
      file: { modifiedAt: number } | null
    }
    expect(fakeState.uploads).toBe(2)

    await app.evaluate(() => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as { clearSyncTestState: () => void }
      hook.clearSyncTestState()
    })
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
  }
})
