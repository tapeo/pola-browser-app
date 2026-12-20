import { test, expect } from '@playwright/test'
import { launchApp, cleanupUserData } from '../harness/app'

test('startup: the window opens and the sidebar is ready', async () => {
  const launched = await launchApp()
  try {
    const state = await launched.view()
    expect(state.ready).toBe(true)
    expect(state.profiles.length).toBe(1)
    expect(state.spaces.length).toBe(1)
    await expect(launched.page.getByLabel('Address field')).toBeVisible()
    await launched.page.screenshot({ path: '/tmp/pola-smoke.png' })
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
  }
})
