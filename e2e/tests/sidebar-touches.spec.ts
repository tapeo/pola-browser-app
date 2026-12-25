import { test, expect } from '@playwright/test'
import { cleanupUserData, invokeFromPage, launchApp, pressKey, waitFor, type LaunchedApp } from '../harness/app'
import { startServer, type TestServer } from '../harness/server'

async function withApp(run: (launched: LaunchedApp, server: TestServer) => Promise<void>): Promise<void> {
  const server = await startServer()
  const launched = await launchApp()
  try {
    await run(launched, server)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
}

async function openTab({ page, view }: LaunchedApp, url: string): Promise<string> {
  const created = await invokeFromPage(page, 'tabs.create', { url })
  const tabId = (created as { result: string }).result
  await waitFor(async () => {
    const state = await view()
    return state.activeTabId === tabId && state.tabs[tabId]?.runtime.loaded === true
  })
  return tabId
}

test('copy address: the button and the shortcut copy the current address', async () => {
  await withApp(async (launched, server) => {
    const { app, page } = launched
    const url = `${server.url}/page2`
    await openTab(launched, url)
    const readClipboard = () => app.evaluate(({ clipboard }) => clipboard.readText())
    const writeClipboard = (text: string) => app.evaluate(({ clipboard }, value) => clipboard.writeText(value), text)
    const previous = await readClipboard()
    try {
      await writeClipboard('')
      await page.locator('.url-bar').hover()
      await page.locator('.url-copy').click()
      await waitFor(async () => (await readClipboard()) === url)
      await expect(page.locator('.url-copy-done')).toHaveCount(1)
      await expect(page.locator('.url-copy-done')).toHaveCount(0)

      await writeClipboard('')
      let modifier: 'meta' | 'control' = 'meta'
      if (process.platform !== 'darwin') {
        modifier = 'control'
      }
      await pressKey(app, { keyCode: 'C', modifiers: [modifier, 'shift'] })
      await waitFor(async () => (await readClipboard()) === url)
      await expect(page.locator('.url-copy-done')).toHaveCount(1)
    } finally {
      await writeClipboard(previous)
    }
  })
})

test('sliding selection: the ghost row is removed and reduced motion adds none', async () => {
  await withApp(async (launched, server) => {
    const { page, view } = launched
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    const ids: string[] = []
    for (const path of ['page1', 'page2', 'article']) {
      ids.push(await openTab(launched, `${server.url}/${path}`))
    }
    await page.evaluate(() => {
      const counter = window as unknown as { ghosts: number }
      counter.ghosts = 0
      new MutationObserver((records) => {
        for (const record of records) {
          for (const node of record.addedNodes) {
            if (node instanceof HTMLElement && node.classList.contains('tab-selection-ghost')) {
              counter.ghosts += 1
            }
          }
        }
      }).observe(document.body, { childList: true, subtree: true })
    })
    const ghosts = () => page.evaluate(() => (window as unknown as { ghosts: number }).ghosts)
    const activate = async (tabId: string) => {
      await invokeFromPage(page, 'tabs.activate', { tabId })
      await expect(page.locator(`[data-testid="tab-row"][data-line-id="${tabId}"]`)).toHaveAttribute('data-active', 'true')
    }

    for (const tabId of [ids[0], ids[1], ids[0], ids[2]]) {
      await activate(tabId)
    }
    await waitFor(async () => (await ghosts()) > 0)
    await expect(page.locator('.tab-selection-ghost')).toHaveCount(0)
    await expect(page.locator('[data-selection-arriving]')).toHaveCount(0)

    await page.emulateMedia({ reducedMotion: 'reduce' })
    const before = await ghosts()
    await activate(ids[0])
    expect(await ghosts()).toBe(before)
  })
})
