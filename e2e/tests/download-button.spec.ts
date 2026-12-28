import fs from 'node:fs'
import path from 'node:path'
import { test, expect } from '@playwright/test'
import { cleanupUserData, clickInTab, execInTab, invokeFromPage, launchApp, waitFor } from '../harness/app'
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

async function openPage1(): Promise<{
  launched: Awaited<ReturnType<typeof launchApp>>
  server: Awaited<ReturnType<typeof startServer>>
  tabId: string
}> {
  const server = await startServer()
  const launched = await launchApp()
  const { page, view } = launched
  await invokeFromPage(page, 'shell.updateSettings', { patch: { downloadPrompt: 'never', downloadDir: launched.userDataDir } })
  const created = await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
  const tabId = (created as { result: string }).result
  await waitFor(async () => (await view()).tabs[tabId]?.runtime.loaded === true)
  return { launched, server, tabId }
}

test('downloads: hiding an active download keeps it downloading and stays hidden when it completes', async () => {
  const { launched, server, tabId } = await openPage1()
  try {
    const { app, page, view } = launched
    await execInTab(app, tabId, "document.getElementById('slow').click()")
    await waitFor(async () => {
      const first = (await view()).downloads[0]
      return first?.state === 'progressing' && first.receivedBytes > 0 && first.totalBytes > 0
    })
    const bar = page.locator('[data-testid="download-bar"]')
    const state = bar.locator('.download-bar-state')
    await expect(state).toContainText(' of ')
    expect(await state.textContent()).not.toContain(path.basename(launched.userDataDir))
    const activeHeight = await bar.evaluate((element: HTMLElement) => element.offsetHeight)

    await page.getByRole('button', { name: 'Hide, the download continues' }).click()
    await expect(bar).toHaveCount(0)
    expect((await view()).downloads[0].state).toBe('progressing')
    await expect(page.locator('.downloads-ring.visible')).toHaveCount(1)

    await waitFor(async () => (await view()).downloads[0]?.state === 'completed')
    expect(fs.existsSync(path.join(launched.userDataDir, 'slow-download.bin'))).toBe(true)
    await new Promise((resolve) => setTimeout(resolve, 400))
    await expect(bar).toHaveCount(0)

    await execInTab(app, tabId, "document.getElementById('download').click()")
    await expect(page.locator('.download-bar-progress-done')).toHaveCount(1)
    const doneHeight = await bar.evaluate((element: HTMLElement) => element.offsetHeight)
    expect(doneHeight).toBe(activeHeight)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('downloads: a new download appears in the bar after hiding an active one', async () => {
  const { launched, server, tabId } = await openPage1()
  try {
    const { app, page, view } = launched
    await execInTab(app, tabId, "document.getElementById('slow').click()")
    await waitFor(async () => {
      const first = (await view()).downloads[0]
      return first?.state === 'progressing' && first.totalBytes > 0
    })
    await page.getByRole('button', { name: 'Hide, the download continues' }).click()
    const bar = page.locator('[data-testid="download-bar"]')
    await expect(bar).toHaveCount(0)

    await execInTab(app, tabId, "document.getElementById('slow').click()")
    await expect(bar.locator('.download-bar-title')).toHaveText('slow-download (1).bin')
    await waitFor(async () => {
      const active = (await view()).downloads.filter((item) => item.state === 'progressing')
      return active.length === 2
    })

    const current = await view()
    for (const item of current.downloads) {
      if (item.state === 'progressing') {
        await invokeFromPage(page, 'downloads.cancel', { id: item.id })
      }
    }
    await waitFor(async () => (await view()).downloads.every((item) => item.state !== 'progressing'))
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('downloads: a hidden download that fails shows the bar again', async () => {
  const { launched, server, tabId } = await openPage1()
  try {
    const { app, page, view } = launched
    await execInTab(app, tabId, "document.getElementById('fail').click()")
    await waitFor(async () => {
      const first = (await view()).downloads[0]
      return first?.state === 'progressing'
    })
    const bar = page.locator('[data-testid="download-bar"]')
    await page.getByRole('button', { name: 'Hide, the download continues' }).click()
    await expect(bar).toHaveCount(0)

    await waitFor(async () => (await view()).downloads[0]?.state === 'interrupted')
    await expect(bar).toHaveCount(1)
    await expect(bar.locator('.download-bar-state')).toHaveText('Download failed')
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})
