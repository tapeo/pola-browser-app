import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test, expect } from '@playwright/test'
import { cleanupUserData, execInTab, invokeFromPage, launchApp, pressKey, waitFor } from '../harness/app'
import { startServer } from '../harness/server'
import type { ViewState } from '../../src/shared/common/types'

async function summaryVisits(page: import('@playwright/test').Page): Promise<number> {
  const response = (await invokeFromPage(page, 'statistics.summary', { range: 'today' })) as {
    ok: boolean
    result?: { visits: number }
  }
  return response.result?.visits ?? 0
}

async function historyRows(page: import('@playwright/test').Page): Promise<{ url: string }[]> {
  const response = (await invokeFromPage(page, 'history.query', { limit: 500 })) as {
    ok: boolean
    result?: { rows: { url: string }[] }
  }
  return response.result?.rows ?? []
}

test('private browsing: isolated session, no local records and cleared on close', async () => {
  const server = await startServer()
  const launched = await launchApp()
  const downloadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-private-dl-'))
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'shell.updateSettings', {
      patch: { downloadDir, downloadPrompt: 'never' }
    })
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1?setcookie=normal` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].runtime.loaded && current.tabs[id].record.profileId !== 'private')
    })
    const normalTabId = (await view()).activeTabId as string
    await waitFor(async () => (await execInTab(app, normalTabId, 'document.cookie')) === 'profile=normal')
    const visitsBefore = await summaryVisits(page)

    const opened = await invokeFromPage(page, 'private.newTab')
    expect((opened as { ok: boolean }).ok).toBe(true)
    await waitFor(async () => {
      const current = await view()
      return Boolean(current.newTab.open && current.newTab.mode === 'new' && current.newTab.private)
    })
    await expect(page.getByTestId('private-banner')).toHaveCount(0)

    await invokeFromPage(page, 'navigation.openInSpace', {
      url: `${server.url}/page1?privatebrowsingtest=1`,
      profileId: 'private'
    })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].record.profileId === 'private' && current.tabs[id].runtime.loaded)
    })
    const privateTabId = (await view()).activeTabId as string
    const privatePlacement = (await view()).placements[privateTabId]
    expect(privatePlacement?.private).toBe(true)
    expect(await execInTab(app, privateTabId, 'document.cookie')).toBe('')

    await execInTab(app, privateTabId, "location.href = '/page1?setcookie=private'")
    await waitFor(async () => {
      const current = await view()
      return Boolean(
        current.tabs[privateTabId].record.url.endsWith('/page1?setcookie=private') &&
          current.tabs[privateTabId].runtime.loading === false
      )
    })
    await waitFor(async () => (await execInTab(app, privateTabId, 'document.cookie')) === 'profile=private')
    expect(await execInTab(app, normalTabId, 'document.cookie')).toBe('profile=normal')

    await execInTab(app, privateTabId, "document.getElementById('download').click()")
    await waitFor(async () => {
      const current = await view()
      return current.downloads.some((item) => item.profileId === 'private' && item.state === 'completed')
    })
    expect(fs.existsSync(path.join(downloadDir, 'test-download.bin'))).toBe(true)

    const rows = await historyRows(page)
    expect(rows.some((row) => row.url.includes('privatebrowsingtest') || row.url.includes('setcookie=private'))).toBe(false)
    expect(await summaryVisits(page)).toBe(visitsBefore)
    const privateSuggestions = (await invokeFromPage(page, 'suggestions.query', {
      query: 'privatebrowsingtest',
      profileId: 'private'
    })) as { ok: boolean; result?: unknown[] }
    expect(privateSuggestions.result).toEqual([])
    const normalSuggestions = (await invokeFromPage(page, 'suggestions.query', {
      query: 'privatebrowsingtest',
      profileId: (await view()).profiles[0].id
    })) as { ok: boolean; result?: unknown[] }
    expect(normalSuggestions.result).toEqual([])

    await new Promise((resolve) => setTimeout(resolve, 700))
    const duringPath = path.join(launched.userDataDir, 'state.json')
    if (fs.existsSync(duringPath)) {
      const duringText = fs.readFileSync(duringPath, 'utf8')
      expect(duringText).not.toContain('privatebrowsingtest')
      expect(duringText).not.toContain('setcookie=private')
      expect(duringText).not.toContain('test-download.bin')
    }

    const closed = await invokeFromPage(page, 'private.closeSession')
    expect((closed as { ok: boolean }).ok).toBe(true)
    await waitFor(async () => {
      const current = await view()
      return Boolean(current.activeTabId === normalTabId && current.downloads.length === 0)
    })
    await waitFor(() => Promise.resolve(fs.existsSync(duringPath)))
    const afterText = fs.readFileSync(duringPath, 'utf8')
    expect(afterText).not.toContain('privatebrowsingtest')
    expect(afterText).not.toContain('setcookie=private')
    expect(afterText).not.toContain('test-download.bin')
    expect(await execInTab(app, normalTabId, 'document.cookie')).toBe('profile=normal')

    await invokeFromPage(page, 'private.newTab')
    await waitFor(async () => {
      const current = await view()
      return Boolean(current.newTab.open && current.newTab.mode === 'new' && current.newTab.private)
    })
    await invokeFromPage(page, 'navigation.openInSpace', {
      url: `${server.url}/page1?privatebrowsingtest=2`,
      profileId: 'private'
    })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].record.profileId === 'private' && current.tabs[id].runtime.loaded)
    })
    const secondPrivateTab = (await view()).activeTabId as string
    expect(await execInTab(app, secondPrivateTab, 'document.cookie')).toBe('')
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
    fs.rmSync(downloadDir, { recursive: true, force: true })
  }
})

test('private browsing: shortcut opens the private new tab panel and toggles it', async () => {
  const launched = await launchApp()
  try {
    const { page, view } = launched
    await invokeFromPage(page, 'tabs.create', { url: 'about:blank' })
    await waitFor(async () => (await view()).activeTabId !== null)
    await pressKey(launched.app, { keyCode: 'N', modifiers: ['meta', 'shift'] })
    await waitFor(async () => {
      const current: ViewState = await view()
      return Boolean(current.newTab.open && current.newTab.mode === 'new' && current.newTab.private)
    })
    const firstRequest = (await view()).newTab.requestId
    await pressKey(launched.app, { keyCode: 'N', modifiers: ['meta', 'shift'] })
    await waitFor(async () => {
      const current: ViewState = await view()
      return Boolean(current.newTab.open && !current.newTab.private)
    })
    expect((await view()).newTab.requestId).toBe(firstRequest)
    await pressKey(launched.app, { keyCode: 'N', modifiers: ['meta', 'shift'] })
    await waitFor(async () => {
      const current: ViewState = await view()
      return Boolean(current.newTab.open && current.newTab.private)
    })
    expect((await view()).newTab.requestId).toBe(firstRequest)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
  }
})

test('private browsing: converting a single tab both ways keeps sessions isolated', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].runtime.loaded && current.tabs[id].record.profileId !== 'private')
    })
    const normalTabId = (await view()).activeTabId as string
    await execInTab(app, normalTabId, "document.cookie = 'profile=normal; path=/; max-age=3600'")
    expect(await execInTab(app, normalTabId, 'document.cookie')).toBe('profile=normal')

    const toPrivate = await invokeFromPage(page, 'tabs.setPrivate', { tabId: normalTabId, private: true })
    expect((toPrivate as { ok: boolean; result?: boolean }).result).toBe(true)
    await waitFor(async () => {
      const current = await view()
      return Boolean(
        current.tabs[normalTabId].record.profileId === 'private' &&
          current.placements[normalTabId]?.private === true &&
          current.tabs[normalTabId].runtime.loaded
      )
    })
    expect(await execInTab(app, normalTabId, 'document.cookie')).toBe('')
    await execInTab(app, normalTabId, "document.cookie = 'profile=private; path=/; max-age=3600'")
    expect(await execInTab(app, normalTabId, 'document.cookie')).toBe('profile=private')

    const backToNormal = await invokeFromPage(page, 'tabs.setPrivate', { tabId: normalTabId, private: false })
    expect((backToNormal as { ok: boolean; result?: boolean }).result).toBe(true)
    await waitFor(async () => {
      const current = await view()
      return Boolean(
        current.tabs[normalTabId].record.profileId !== 'private' &&
          !current.placements[normalTabId]?.private &&
          current.tabs[normalTabId].runtime.loaded
      )
    })
    expect(await execInTab(app, normalTabId, 'document.cookie')).toBe('profile=normal')

    const againPrivate = await invokeFromPage(page, 'tabs.setPrivate', { tabId: normalTabId, private: true })
    expect((againPrivate as { ok: boolean; result?: boolean }).result).toBe(true)
    await waitFor(async () => {
      const current = await view()
      return Boolean(
        current.tabs[normalTabId].record.profileId === 'private' && current.tabs[normalTabId].runtime.loaded
      )
    })
    expect(await execInTab(app, normalTabId, 'document.cookie')).toBe('')

    await execInTab(app, normalTabId, "(window.open('/page1?popupprivate=1'), 1)")
    await waitFor(async () => {
      const current = await view()
      return Object.values(current.tabs).some(
        (tab) => tab.record.profileId === 'private' && tab.record.url.includes('popupprivate=1')
      )
    })
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})
