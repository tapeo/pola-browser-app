import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import type { AddressInfo } from 'node:net'

import { expect, test } from '@playwright/test'
import type { ElectronApplication } from '@playwright/test'

import {
  cleanupUserData,
  execInTab,
  invokeFromPage,
  launchApp,
  waitFor,
  waitForWindow,
  type LaunchedApp
} from '../harness/app'
import { startPushServer } from '../harness/push-server'
import { startServer } from '../harness/server'

const DATA_PAGE = `<!doctype html><html><head><title>Data</title></head><body><script>
window.write = async (value) => {
  document.cookie = 'mark=' + value + '; path=/; max-age=3600'
  localStorage.setItem('mark', value)
  await new Promise((resolve, reject) => {
    const request = indexedDB.open('mark', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('values')
    request.onsuccess = () => { request.result.close(); resolve() }
    request.onerror = () => reject(request.error)
  })
  const cache = await caches.open('mark')
  await cache.put('/mark', new Response(value))
  await navigator.serviceWorker.register('/data-sw.js')
  await navigator.serviceWorker.ready
  return true
}
window.read = async () => ({
  cookie: document.cookie,
  localStorage: localStorage.getItem('mark'),
  indexedDB: (await indexedDB.databases()).length,
  caches: (await caches.keys()).length,
  workers: (await navigator.serviceWorker.getRegistrations()).length
})
</script></body></html>`

const EMPTY = { cookie: '', localStorage: null, indexedDB: 0, caches: 0, workers: 0 }

function written(value: string) {
  return { cookie: `mark=${value}`, localStorage: value, indexedDB: 1, caches: 1, workers: 1 }
}

interface DataServer {
  url: string
  otherUrl: string
  headers: http.IncomingHttpHeaders[]
  close(): Promise<void>
}

async function startDataServer(): Promise<DataServer> {
  const headers: http.IncomingHttpHeaders[] = []
  const server = http.createServer((req, res) => {
    if (req.url === '/data-sw.js') {
      res.writeHead(200, { 'content-type': 'text/javascript' })
      res.end("self.addEventListener('fetch', () => {})")
      return
    }
    headers.push(req.headers)
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(DATA_PAGE)
  })
  await new Promise<void>((resolve) => server.listen(0, () => resolve()))
  const { port } = server.address() as AddressInfo
  return {
    url: `http://127.0.0.1:${port}/data`,
    otherUrl: `http://localhost:${port}/data`,
    headers,
    close: () => new Promise<void>((resolve) => server.close(() => resolve()))
  }
}

async function answerDialogs(app: ElectronApplication, response: number): Promise<void> {
  await app.evaluate((_electron, message: number) => {
    const hook = (globalThis as Record<string, unknown>).__polaE2E as { setDialogStub: (next: unknown) => void }
    hook.setDialogStub({ message })
  }, response)
}

async function dialogMessages(app: ElectronApplication): Promise<string[]> {
  return app.evaluate(() => {
    const hook = (globalThis as Record<string, unknown>).__polaE2E as { getDialogCalls: () => { message: string }[] }
    return hook.getDialogCalls().map((call) => call.message)
  })
}

async function openTab(launched: LaunchedApp, url: string, profileId?: string): Promise<string> {
  const created = await invokeFromPage(launched.page, 'tabs.create', { url, profileId })
  const tabId = (created as { result: string }).result
  await waitFor(async () => {
    const state = await launched.view()
    return state.activeTabId === tabId && state.tabs[tabId]?.runtime.loaded === true
  })
  await waitFor(async () => (await execInTab(launched.app, tabId, 'document.readyState')) === 'complete')
  return tabId
}

async function markForReload(launched: LaunchedApp, tabId: string): Promise<void> {
  await execInTab(launched.app, tabId, 'window.stamp = true')
}

async function waitForReload(launched: LaunchedApp, tabId: string): Promise<void> {
  await waitFor(
    async () =>
      (await execInTab(launched.app, tabId, "window.stamp === undefined && document.readyState === 'complete'")) === true
  )
}

function read(launched: LaunchedApp, tabId: string): Promise<unknown> {
  return execInTab(launched.app, tabId, 'window.read()')
}

async function cookieCount(app: ElectronApplication, profileId: string): Promise<number> {
  return app.evaluate(async (electronModule, id: string) => {
    const cookies = await electronModule.session.fromPartition(`persist:profile-${id}`).cookies.get({})
    return cookies.length
  }, profileId)
}

function clearProfile(launched: LaunchedApp, profileId: string): Promise<unknown> {
  return invokeFromPage(launched.page, 'browsingData.clearProfile', { profileId })
}

async function activate(launched: LaunchedApp, tabId: string): Promise<void> {
  await invokeFromPage(launched.page, 'tabs.activate', { tabId })
  await waitFor(async () => (await launched.view()).activeTabId === tabId)
}

function writeExtension(): string {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-ext-data-'))
  const manifest = {
    manifest_version: 3,
    name: 'Pola Data Extension',
    version: '1.0.0',
    background: { service_worker: 'sw.js' }
  }
  fs.writeFileSync(path.join(directory, 'manifest.json'), JSON.stringify(manifest))
  fs.writeFileSync(
    path.join(directory, 'sw.js'),
    'chrome.runtime.onMessage.addListener((_message, _sender, sendResponse) => sendResponse(true))'
  )
  fs.writeFileSync(path.join(directory, 'popup.html'), '<!doctype html><html><body>popup</body></html>')
  return directory
}

const OPEN_STORE = `new Promise((resolve, reject) => {
  const request = indexedDB.open('kept', 1)
  request.onupgradeneeded = () => request.result.createObjectStore('values')
  request.onsuccess = () => resolve(request.result)
  request.onerror = () => reject(request.error)
})`

const WRITE_EXTENSION_DATA = `${OPEN_STORE}.then((database) => new Promise((resolve) => {
  const transaction = database.transaction('values', 'readwrite')
  transaction.objectStore('values').put('kept', 'mark')
  transaction.oncomplete = () => resolve(true)
}))`

const READ_EXTENSION_DATA = `${OPEN_STORE}.then((database) => new Promise((resolve) => {
  const request = database.transaction('values').objectStore('values').get('mark')
  request.onsuccess = () => resolve(request.result ?? null)
}))`

async function expectExtensionIntact(launched: LaunchedApp, tabId: string): Promise<void> {
  await waitFor(async () => (await execInTab(launched.app, tabId, 'document.readyState')) === 'complete')
  expect(await execInTab(launched.app, tabId, READ_EXTENSION_DATA)).toBe('kept')
  await waitFor(
    async () =>
      (await execInTab(launched.app, tabId, "chrome.runtime.sendMessage('ping').then((reply) => reply === true)")) === true
  )
}

async function expectChromeIdentity(launched: LaunchedApp, server: DataServer): Promise<void> {
  server.headers.length = 0
  await openTab(launched, `${server.url}?identity=${Date.now()}`)
  expect(server.headers[0]?.['sec-ch-ua']).toContain('Google Chrome')
}

test('browsing data: extensions keep their data and the Chrome identity stays, also after a restart', async () => {
  const server = await startDataServer()
  const extensionDir = writeExtension()
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-data-e2e-'))
  let launched = await launchApp({ userDataDir })
  try {
    const profileId = (await launched.view()).profiles[0].id
    await invokeFromPage(launched.page, 'extensions.loadUnpacked', { directory: extensionDir })
    await waitFor(async () => (await launched.view()).extensions.some((item) => item.profiles[profileId] === 'on'))
    const extensionId = (await launched.view()).extensions[0].id
    const popupUrl = `chrome-extension://${extensionId}/popup.html`
    const extensionTab = await openTab(launched, popupUrl)
    expect(await execInTab(launched.app, extensionTab, WRITE_EXTENSION_DATA)).toBe(true)

    await answerDialogs(launched.app, 0)
    await markForReload(launched, extensionTab)
    expect(await clearProfile(launched, profileId)).toEqual({ ok: true, result: true })
    await waitForReload(launched, extensionTab)
    await expectExtensionIntact(launched, extensionTab)
    await expectChromeIdentity(launched, server)

    await launched.app.close()
    launched = await launchApp({ userDataDir })
    await expectExtensionIntact(launched, await openTab(launched, popupUrl))
    await expectChromeIdentity(launched, server)
  } finally {
    await launched.app.close()
    await cleanupUserData(userDataDir)
    fs.rmSync(extensionDir, { recursive: true, force: true })
    await server.close()
  }
})

test('browsing data: clearing a profile asks first and leaves the other profiles alone', async () => {
  const server = await startDataServer()
  const launched = await launchApp()
  try {
    const { app, page, view } = launched
    await invokeFromPage(page, 'profiles.create', { name: 'Work' })
    await waitFor(async () => (await view()).profiles.length === 2)
    const [first, second] = (await view()).profiles.map((profile) => profile.id)

    const background = await openTab(launched, server.url, first)
    await execInTab(app, background, "window.write('a')")
    const otherProfile = await openTab(launched, server.url, second)
    await execInTab(app, otherProfile, "window.write('b')")
    const visible = await openTab(launched, server.otherUrl, first)
    await execInTab(app, visible, "window.write('c')")

    await answerDialogs(app, 1)
    expect(await clearProfile(launched, first)).toEqual({ ok: true, result: false })
    expect((await view()).tabs[background].runtime.loaded).toBe(true)
    expect(await read(launched, visible)).toEqual(written('c'))

    await answerDialogs(app, 0)
    await markForReload(launched, visible)
    expect(await clearProfile(launched, first)).toEqual({ ok: true, result: true })
    expect((await dialogMessages(app))[0]).toContain('Clear browsing data for')
    await waitForReload(launched, visible)

    expect((await view()).tabs[background].runtime.loaded).toBe(false)
    expect(await read(launched, visible)).toEqual(EMPTY)
    expect(await cookieCount(app, first)).toBe(0)
    expect(await read(launched, await openTab(launched, server.url, first))).toEqual(EMPTY)
    await activate(launched, otherProfile)
    expect(await read(launched, otherProfile)).toEqual(written('b'))

    const history = (await invokeFromPage(page, 'history.query', { limit: 500 })) as { result: { rows: unknown[] } }
    expect(history.result.rows.length).toBeGreaterThan(0)

    await invokeFromPage(page, 'shell.openSettings')
    const settings = await waitForWindow(app, '/settings/index.html')
    await settings.getByRole('button', { name: 'Profiles' }).click()
    await answerDialogs(app, 1)
    await settings.getByRole('button', { name: 'Clear data…' }).first().click()
    await waitFor(async () => (await dialogMessages(app)).length === 1)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('browsing data: clearing one site from Site settings keeps the other sites and the permissions', async () => {
  const server = await startDataServer()
  const launched = await launchApp()
  try {
    const { app, page, view } = launched
    const other = await openTab(launched, server.otherUrl)
    await execInTab(app, other, "window.write('other')")
    const tabId = await openTab(launched, server.url)
    await execInTab(app, tabId, "window.write('site')")

    await invokeFromPage(page, 'siteSettings.open', { tabId })
    await waitFor(async () => (await view()).siteSettings !== null)
    await invokeFromPage(page, 'siteSettings.setOption', { sectionId: 'permissions', optionId: 'camera', value: 'block' })
    const section = (await view()).siteSettings?.sections.at(-1)
    expect(section?.id).toBe('browsing-data')
    expect(section?.rows.map((row) => row.kind)).toEqual(['action'])

    await answerDialogs(app, 0)
    await markForReload(launched, tabId)
    await waitFor(async () =>
      app.evaluate(async (electronModule) => {
        const contents = electronModule.webContents
          .getAllWebContents()
          .find((item) => item.getURL().includes('/sitesettings/index.html'))
        if (!contents) {
          return false
        }
        return contents.executeJavaScript(
          "(() => { const button = document.querySelector('[data-section-id=browsing-data] button'); button?.click(); return Boolean(button) })()"
        )
      })
    )
    await waitFor(async () => (await view()).siteSettings === null)
    await waitForReload(launched, tabId)

    expect(await read(launched, tabId)).toEqual(EMPTY)
    await activate(launched, other)
    expect(await read(launched, other)).toEqual(written('other'))

    await invokeFromPage(page, 'siteSettings.open', { tabId })
    await waitFor(async () => (await view()).siteSettings?.tabId === tabId)
    const permissions = (await view()).siteSettings?.sections.find((item) => item.id === 'permissions')
    expect(permissions?.rows.find((row) => row.id === 'camera')?.value).toBe('block')
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

async function subscribe(launched: LaunchedApp, tabId: string): Promise<string> {
  const endpoint = await execInTab(
    launched.app,
    tabId,
    `window.ready
      .then((registration) => registration.pushManager.subscribe({ userVisibleOnly: true }))
      .then((subscription) => subscription.endpoint)`,
    true
  )
  return endpoint as string
}

test('browsing data: push subscriptions end and the site can subscribe again', async () => {
  const site = await startServer()
  const push = await startPushServer()
  const launched = await launchApp({ env: { POLA_PUSH_SERVER_URL: push.wsUrl } })
  try {
    const { app, page, view } = launched
    const profileId = (await view()).profiles[0].id
    const tabId = await openTab(launched, `${site.url}/push-page`)
    await invokeFromPage(page, 'siteSettings.open', { tabId })
    await invokeFromPage(page, 'siteSettings.setOption', { sectionId: 'permissions', optionId: 'notifications', value: 'allow' })
    await invokeFromPage(page, 'siteSettings.close', {})
    const before = await subscribe(launched, tabId)

    await answerDialogs(app, 0)
    await markForReload(launched, tabId)
    expect(await clearProfile(launched, profileId)).toEqual({ ok: true, result: true })
    await waitForReload(launched, tabId)

    expect(await execInTab(app, tabId, 'window.ready.then((r) => r.pushManager.getSubscription())')).toBeNull()
    expect(await subscribe(launched, tabId)).not.toBe(before)

    await invokeFromPage(page, 'siteSettings.open', { tabId })
    await markForReload(launched, tabId)
    expect(await invokeFromPage(page, 'siteSettings.runAction', { sectionId: 'browsing-data', optionId: 'clear' })).toEqual({
      ok: true,
      result: true
    })
    await waitForReload(launched, tabId)

    await waitFor(async () => push.unregisters.length === 1)
    expect(await execInTab(app, tabId, 'window.ready.then((r) => r.pushManager.getSubscription())')).toBeNull()
  } finally {
    await launched.app.close()
    await push.close()
    await site.close()
    await cleanupUserData(launched.userDataDir)
  }
})
