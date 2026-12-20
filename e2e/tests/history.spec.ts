import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test, expect } from '@playwright/test'
import {
  cleanupUserData,
  execInTab,
  invokeFromPage,
  launchApp,
  waitFor,
  waitForWindow
} from '../harness/app'
import { startServer } from '../harness/server'
import type { ElectronApplication } from '@playwright/test'
import type { HistoryQueryResult } from '../../src/features/history/shared/types'

async function historyRows(app: ElectronApplication): Promise<HistoryQueryResult['rows']> {
  const response = (await invokeFromPageFromApp(app, 'history.query', { limit: 500 })) as {
    ok: boolean
    result?: HistoryQueryResult
  }
  return response.result?.rows ?? []
}

async function invokeFromPageFromApp(app: ElectronApplication, command: string, args?: unknown): Promise<unknown> {
  return app.evaluate(
    async (_electron, payload: { command: string; args?: unknown }) => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as { getMainWindow: () => Electron.BrowserWindow | null }
      const window = hook.getMainWindow()
      if (!window) {
        return null
      }
      return window.webContents.executeJavaScript(
        `window.pola.invoke(${JSON.stringify(payload.command)}, ${JSON.stringify(payload.args ?? null)})`
      )
    },
    { command, args }
  )
}

async function waitForHistory(app: ElectronApplication, predicate: (rows: HistoryQueryResult['rows']) => boolean): Promise<void> {
  await waitFor(async () => predicate(await historyRows(app)))
}

async function openHistorySection(settings: import('@playwright/test').Page): Promise<void> {
  await settings.getByRole('button', { name: 'History' }).click()
  await expect(settings.getByRole('heading', { name: 'History' })).toBeVisible()
}

test('history: settings shows visited pages, search, remove, open and clear', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const state = await view()
      const id = state.activeTabId
      return Boolean(id && state.tabs[id].runtime.loaded && state.tabs[id].record.title === 'Page one')
    })
    const tabId = (await view()).activeTabId as string
    await execInTab(app, tabId, "location.href = '/page2'")
    await waitFor(async () => {
      const state = await view()
      return Boolean(
        state.tabs[tabId] &&
          state.tabs[tabId].record.url.endsWith('/page2') &&
          state.tabs[tabId].runtime.loaded &&
          state.tabs[tabId].record.title === 'Page two'
      )
    })
    await waitForHistory(
      app,
      (rows) =>
        rows.some((row) => row.url.endsWith('/page1') && row.title === 'Page one') &&
        rows.some((row) => row.url.endsWith('/page2') && row.title === 'Page two')
    )

    await invokeFromPage(page, 'shell.openSettings')
    const settings = await waitForWindow(app, '/settings/index.html')
    await openHistorySection(settings)
    await expect(settings.locator('div.ui-section-header', { hasText: 'Today' })).toBeVisible()
    await expect(settings.locator('.history-row-title')).toHaveCount(2)
    await expect(settings.locator('.history-row-title').nth(0)).toHaveText('Page two')
    await expect(settings.locator('.history-row-title').nth(1)).toHaveText('Page one')

    const search = settings.getByLabel('Search history')
    await search.fill('two')
    await expect(settings.locator('.history-row-title')).toHaveCount(1)
    await expect(settings.locator('.history-row-title')).toHaveText('Page two')
    await search.fill('')
    await expect(settings.locator('.history-row-title')).toHaveCount(2)

    const pageOneRow = settings.locator('.history-row', { hasText: 'Page one' })
    await pageOneRow.hover()
    await pageOneRow.getByLabel('Remove from history').click()
    await expect(settings.locator('.history-row-title')).toHaveCount(1)
    await waitForHistory(app, (rows) => rows.length === 1 && rows[0].url.endsWith('/page2'))

    const tabsBefore = Object.keys((await view()).tabs).length
    await settings.locator('.history-row', { hasText: 'Page two' }).locator('.history-row-main').click()
    await waitFor(async () => {
      const state = await view()
      return Boolean(
        Object.keys(state.tabs).length === tabsBefore + 1 &&
          state.activeTabId &&
          state.tabs[state.activeTabId].record.url.endsWith('/page2') &&
          state.tabs[state.activeTabId].record.title === 'Page two' &&
          state.tabs[state.activeTabId].runtime.loaded
      )
    })

    const afterOpen = await view()
    for (const id of Object.keys(afterOpen.tabs)) {
      if (id !== afterOpen.activeTabId) {
        await invokeFromPage(page, 'tabs.close', { tabId: id })
      }
    }
    await waitFor(async () => Object.keys((await view()).tabs).length === 1)
    const profileId = (await view()).profiles[0].id
    const suggestionsBefore = (await invokeFromPage(page, 'suggestions.query', { query: 'page', profileId })) as {
      ok: boolean
      result?: { kind?: string; url?: string }[]
    }
    expect(suggestionsBefore.ok).toBe(true)
    expect(
      (suggestionsBefore.result ?? []).some((item) => item.kind === 'visit' && item.url?.endsWith('/page2'))
    ).toBe(true)

    await app.evaluate(() => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as { setDialogStub: (next: unknown) => void }
      hook.setDialogStub({ message: 0 })
    })
    await settings.getByRole('button', { name: 'Clear…' }).click()
    await expect(settings.getByText('No history yet.')).toBeVisible()
    await waitForHistory(app, (rows) => rows.length === 0)
    const suggestionsAfter = (await invokeFromPage(page, 'suggestions.query', { query: 'page', profileId })) as {
      ok: boolean
      result?: { kind?: string; url?: string }[]
    }
    expect(suggestionsAfter.ok).toBe(true)
    expect((suggestionsAfter.result ?? []).filter((item) => item.kind === 'visit')).toEqual([])
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('history: switch off, profile filter and persistence across restart', async () => {
  const server = await startServer()
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-history-e2e-'))
  const first = await launchApp({ userDataDir })
  try {
    const { page, view, app } = first
    await invokeFromPage(page, 'profiles.create', { name: 'Work' })
    await waitFor(async () => (await view()).profiles.length === 2)
    const state = await view()
    const profileA = state.profiles[0].id
    const profileB = state.profiles[1].id

    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1`, profileId: profileA })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].record.profileId === profileA && current.tabs[id].runtime.loaded)
    })
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page2`, profileId: profileB })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].record.profileId === profileB && current.tabs[id].runtime.loaded)
    })
    await waitForHistory(
      app,
      (rows) =>
        rows.some((row) => row.profileId === profileA && row.url.endsWith('/page1')) &&
        rows.some((row) => row.profileId === profileB && row.url.endsWith('/page2'))
    )

    await invokeFromPage(page, 'shell.openSettings')
    const settings = await waitForWindow(app, '/settings/index.html')
    await openHistorySection(settings)
    await expect(settings.locator('.history-row-title')).toHaveCount(2)

    await settings.getByLabel('History profile').selectOption(profileB)
    await expect(settings.locator('.history-row-title')).toHaveCount(1)
    await expect(settings.locator('.history-row-title')).toHaveText('Page two')
    await settings.getByLabel('History profile').selectOption('all')
    await expect(settings.locator('.history-row-title')).toHaveCount(2)

    await settings.getByRole('switch', { name: 'Save history' }).click()
    await waitFor(async () => (await view()).settings.historyEnabled === false)
    await expect(settings.getByText("History is off. New pages aren't saved.")).toBeVisible()

    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page2?fresh=1`, profileId: profileA })
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      return Boolean(id && current.tabs[id].record.url.includes('/page2?fresh=1') && current.tabs[id].runtime.loaded)
    })
    await new Promise((resolve) => setTimeout(resolve, 500))
    const rows = await historyRows(app)
    expect(rows).toHaveLength(2)
    expect(rows.some((row) => row.url.includes('/page2?fresh=1'))).toBe(false)
  } finally {
    await first.app.close()
  }

  const second = await launchApp({ userDataDir })
  try {
    await waitForHistory(second.app, (rows) => {
      return (
        rows.length === 2 &&
        rows.some((row) => row.url.endsWith('/page1')) &&
        rows.some((row) => row.url.endsWith('/page2'))
      )
    })
  } finally {
    await second.app.close()
    await cleanupUserData(userDataDir)
    await server.close()
  }
})
