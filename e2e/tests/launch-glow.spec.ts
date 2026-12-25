import { test, expect } from '@playwright/test'
import { cleanupUserData, launchApp } from '../harness/app'

test('launch: the sidebar glow plays once and leaves', async () => {
  const { app, page, userDataDir } = await launchApp({ motion: true })
  try {
    const glow = page.locator('.launch-glow')
    await expect(glow).toHaveCount(1)
    await expect(glow).toHaveCount(0)
    const phase = await app.evaluate(() => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as { launchGlowPhase: () => string }
      return hook.launchGlowPhase()
    })
    expect(phase).toBe('played')
    const separatePages = await app.evaluate(({ webContents }) =>
      webContents.getAllWebContents().filter((contents) => contents.getURL().startsWith('data:text/html')).length
    )
    expect(separatePages).toBe(0)

    await page.reload()
    await page.locator('.sidebar').waitFor()
    await page.waitForTimeout(1500)
    await expect(glow).toHaveCount(0)
  } finally {
    await app.close()
    await cleanupUserData(userDataDir)
  }
})
