import { test, expect } from '@playwright/test'
import { cleanupUserData, clickInTab, invokeFromPage, launchApp, waitFor } from '../harness/app'
import { startServer } from '../harness/server'

test('downloads: the button shows a check on completion and the bar keeps its height', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { app, page, view } = launched
    await invokeFromPage(page, 'shell.updateSettings', { patch: { downloadPrompt: 'never', downloadDir: launched.userDataDir } })
    const created = await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    const tabId = (created as { result: string }).result
    await waitFor(async () => (await view()).tabs[tabId]?.runtime.loaded === true)
    await page.evaluate(() => {
      const seen = window as unknown as { heights: number[] }
      seen.heights = []
      new MutationObserver(() => {
        const bar = document.querySelector<HTMLElement>('[data-testid="download-bar"]')
        if (bar) {
          seen.heights.push(bar.offsetHeight)
        }
      }).observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true })
    })
    await clickInTab(app, tabId, '#download')
    const done = page.locator('.downloads-done')
    await expect(done).toHaveCount(1)
    await expect(done).toHaveCount(0)
    await expect(page.locator('.download-bar-progress-done')).toHaveCount(1)
    const heights = await page.evaluate(() => (window as unknown as { heights: number[] }).heights)
    const finalHeight = await page.locator('[data-testid="download-bar"]').evaluate((bar: HTMLElement) => bar.offsetHeight)
    expect([...new Set(heights)]).toEqual([finalHeight])
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})
