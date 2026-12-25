import { test, expect } from '@playwright/test'
import { cleanupUserData, launchApp, waitFor } from '../harness/app'

test('launch: the glow layer plays once and is destroyed', { tag: '@window' }, async () => {
  const { app, userDataDir } = await launchApp({ windows: 'visible', motion: true })
  try {
    const phase = () =>
      app.evaluate(() => {
        const hook = (globalThis as Record<string, unknown>).__polaE2E as { launchGlowPhase: () => string }
        return hook.launchGlowPhase()
      })
    await waitFor(async () => (await phase()) === 'played')
    const leftovers = await app.evaluate(({ webContents }) =>
      webContents.getAllWebContents().filter((contents) => contents.getURL().startsWith('data:text/html')).length
    )
    expect(leftovers).toBe(0)
  } finally {
    await app.close()
    await cleanupUserData(userDataDir)
  }
})
