import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test, expect, type ElectronApplication } from '@playwright/test'
import { cleanupUserData, invokeFromPage, launchApp, waitFor, waitForWindow } from '../harness/app'

async function welcomeEval<T>(app: ElectronApplication, code: string): Promise<T | null> {
  return app.evaluate(async (electronModule, script: string) => {
    const found = electronModule.webContents
      .getAllWebContents()
      .find((contents) => !contents.isDestroyed() && contents.getURL().includes('/welcome/index.html'))
    if (!found) {
      return null
    }
    return found.executeJavaScript(script, true)
  }, code)
}

async function welcomeText(app: ElectronApplication, selector: string): Promise<string> {
  const text = await welcomeEval<string>(app, `document.querySelector(${JSON.stringify(selector)})?.textContent ?? ''`)
  return text ?? ''
}

async function welcomeTitle(app: ElectronApplication): Promise<string> {
  return welcomeText(app, '.welcome-title')
}

async function welcomeCounter(app: ElectronApplication): Promise<string> {
  return welcomeText(app, '.welcome-counter')
}

function isDisposedError(error: unknown): boolean {
  return error instanceof Error && /disposed|destroyed|closed/i.test(error.message)
}

async function welcomeClickIgnoringDisposal(app: ElectronApplication, code: string): Promise<void> {
  try {
    await welcomeEval(app, code)
  } catch (error) {
    if (!isDisposedError(error)) {
      throw error
    }
  }
}

async function welcomeClick(app: ElectronApplication, selector: string): Promise<void> {
  await welcomeClickIgnoringDisposal(app, `document.querySelector(${JSON.stringify(selector)})?.click()`)
}

async function welcomeButtonByText(app: ElectronApplication, text: string): Promise<void> {
  await welcomeClickIgnoringDisposal(
    app,
    `(() => {
      const buttons = [...document.querySelectorAll('button')]
      const found = buttons.find((button) => button.textContent === ${JSON.stringify(text)})
      found?.click()
    })()`
  )
}

async function welcomeMakeDefaultState(app: ElectronApplication): Promise<{ found: boolean; disabled: boolean }> {
  const raw = await welcomeEval<string>(
    app,
    `JSON.stringify((() => {
      const button = [...document.querySelectorAll('button')].find((item) => item.textContent === 'Make default')
      if (!button) {
        return { found: false, disabled: false }
      }
      return { found: true, disabled: button.disabled }
    })())`
  )
  if (!raw) {
    return { found: false, disabled: false }
  }
  return JSON.parse(raw) as { found: boolean; disabled: boolean }
}

async function welcomeExists(app: ElectronApplication): Promise<boolean> {
  return app.evaluate((electronModule) => {
    return electronModule.webContents
      .getAllWebContents()
      .some((contents) => !contents.isDestroyed() && contents.getURL().includes('/welcome/index.html'))
  })
}

async function settingsExists(app: ElectronApplication): Promise<boolean> {
  return app.evaluate((electronModule) => {
    return electronModule.webContents
      .getAllWebContents()
      .some((contents) => !contents.isDestroyed() && contents.getURL().includes('/settings/index.html'))
  })
}

async function settingsHasButton(app: ElectronApplication, text: string): Promise<boolean> {
  return app.evaluate(
    async (electronModule, label: string) => {
      const found = electronModule.webContents
        .getAllWebContents()
        .find((contents) => !contents.isDestroyed() && contents.getURL().includes('/settings/index.html'))
      if (!found) {
        return false
      }
      return found.executeJavaScript(
        `[...document.querySelectorAll('button')].some((button) => button.textContent === ${JSON.stringify(label)})`,
        true
      )
    },
    text
  )
}

async function clickSettingsShowWelcome(app: ElectronApplication): Promise<void> {
  await app.evaluate(async (electronModule) => {
    const found = electronModule.webContents
      .getAllWebContents()
      .find((contents) => !contents.isDestroyed() && contents.getURL().includes('/settings/index.html'))
    if (!found) {
      return
    }
    await found.executeJavaScript(
      `(() => {
        const buttons = [...document.querySelectorAll('button')]
        const found = buttons.find((button) => button.textContent === 'Show welcome')
        found?.click()
      })()`,
      true
    )
  })
}

test('onboarding: first launch steps through five screens and completes', async () => {
  const launched = await launchApp({ onboarding: true })
  try {
    const { app, view } = launched
    await waitFor(async () => (await view()).onboarding?.open === true)
    expect((await view()).onboarding?.status).toBe('pending')
    await waitFor(async () => (await welcomeTitle(app)) === 'Welcome to Pola')
    expect(await welcomeCounter(app)).toBe('Step 1 of 5')
    expect(await welcomeText(app, '.import-row .ui-form-row-label span')).toBe('Zen Browser')
    const arcLabel = await welcomeEval<boolean>(
      app,
      `[...document.querySelectorAll('.import-row .ui-form-row-label span')].some((span) => span.textContent === 'Arc')`
    )
    expect(arcLabel).toBe(true)
    const chromeLabel = await welcomeEval<boolean>(
      app,
      `[...document.querySelectorAll('.import-row .ui-form-row-label span')].some((span) => span.textContent === 'Chrome')`
    )
    expect(chromeLabel).toBe(true)
    const safariLabel = await welcomeEval<boolean>(
      app,
      `[...document.querySelectorAll('.import-row .ui-form-row-label span')].some((span) => span.textContent === 'Safari')`
    )
    expect(safariLabel).toBe(true)

    await welcomeClick(app, '.ui-button-primary')
    await waitFor(async () => (await welcomeCounter(app)) === 'Step 2 of 5')
    expect(await welcomeTitle(app)).toBe('Choose the tab style')

    await welcomeClick(app, '.ui-button-primary')
    await waitFor(async () => (await welcomeCounter(app)) === 'Step 3 of 5')
    expect(await welcomeTitle(app)).toBe('Pick a theme')

    await welcomeClick(app, '.ui-button-primary')
    await waitFor(async () => (await welcomeCounter(app)) === 'Step 4 of 5')
    expect(await welcomeTitle(app)).toBe('Add extensions')
    expect(await welcomeEval<number>(app, `document.querySelectorAll('button[data-extension-id]').length`)).toBe(5)

    await welcomeClick(app, '.ui-button-primary')
    await waitFor(async () => (await welcomeCounter(app)) === 'Step 5 of 5')
    expect(await welcomeTitle(app)).toBe('Make Pola your default browser')
    await waitFor(
      async () => (await welcomeText(app, '.welcome-content .ui-form-row-sub')) === 'Available only in the installed app.'
    )
    expect(await welcomeMakeDefaultState(app)).toEqual({ found: true, disabled: true })
    expect(await welcomeText(app, '.welcome-stats-badge')).toBe('Sample data')
    expect(await welcomeText(app, '.welcome-stats-tile-value')).toBe('8h 35m')
    expect(await welcomeEval<number>(app, `document.querySelectorAll('.welcome-stats-day').length`)).toBe(7)
    expect(await welcomeEval<number>(app, `document.querySelectorAll('.welcome-stats-site').length`)).toBe(3)
    expect(await welcomeText(app, '.welcome-stats-site-host')).toBe('mail.example.com')
    expect(await welcomeText(app, '.welcome-note')).toBe(
      'Time and visits per site are kept only on this Mac. You can see them or turn them off in Settings › Statistics.'
    )
    expect(
      await welcomeEval<number>(app, `document.querySelectorAll('.welcome-stats button, .welcome-stats input, .welcome-stats [tabindex]').length`)
    ).toBe(0)

    await welcomeClick(app, '.ui-button-primary')
    await waitFor(async () => (await view()).onboarding?.open === false)
    expect((await view()).onboarding?.status).toBe('completed')
    await waitFor(async () => (await view()).newTab.open === true)
    expect(await welcomeExists(app)).toBe(false)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
  }
})

test('onboarding: extensions step offers five add buttons and installs nothing silently', async () => {
  const launched = await launchApp({ onboarding: true })
  try {
    const { app, view } = launched
    await waitFor(async () => (await view()).onboarding?.open === true)
    await waitFor(async () => (await welcomeTitle(app)) === 'Welcome to Pola')
    await welcomeClick(app, '.ui-button-primary')
    await waitFor(async () => (await welcomeCounter(app)) === 'Step 2 of 5')
    await welcomeClick(app, '.ui-button-primary')
    await waitFor(async () => (await welcomeCounter(app)) === 'Step 3 of 5')
    await welcomeClick(app, '.ui-button-primary')
    await waitFor(async () => (await welcomeCounter(app)) === 'Step 4 of 5')
    expect(await welcomeTitle(app)).toBe('Add extensions')
    const labels = await welcomeEval<string[]>(
      app,
      `JSON.stringify([...document.querySelectorAll('button[data-extension-id]')].map((button) => button.textContent))`
    )
    expect(JSON.parse(labels ?? '[]')).toEqual(['Add', 'Add', 'Add', 'Add', 'Add'])
    await welcomeClick(app, '.ui-button-primary')
    await waitFor(async () => (await welcomeCounter(app)) === 'Step 5 of 5')
    await welcomeClick(app, '.ui-button-primary')
    await waitFor(async () => (await view()).onboarding?.status === 'completed')
    expect((await view()).extensions).toHaveLength(0)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
  }
})

test('onboarding: picking a theme applies it right away', async () => {
  const launched = await launchApp({ onboarding: true })
  try {
    const { app, view } = launched
    await waitFor(async () => (await view()).onboarding?.open === true)
    await waitFor(async () => (await welcomeTitle(app)) === 'Welcome to Pola')
    await welcomeClick(app, '.ui-button-primary')
    await waitFor(async () => (await welcomeCounter(app)) === 'Step 2 of 5')
    await welcomeClick(app, '.ui-button-primary')
    await waitFor(async () => (await welcomeCounter(app)) === 'Step 3 of 5')
    expect(await welcomeTitle(app)).toBe('Pick a theme')
    await welcomeClick(app, 'input[name="welcome-theme"][value="haze"]')
    await waitFor(async () => {
      const themes = (await view()).themes
      return Boolean(themes && themes.lightId === 'haze' && themes.darkId === 'haze' && themes.mode === 'system')
    })
    await welcomeClick(app, 'input[name="welcome-theme"][value="terminal-paper"]')
    await waitFor(async () => {
      const themes = (await view()).themes
      return Boolean(themes && themes.lightId === 'terminal-paper' && themes.darkId === 'terminal-paper' && themes.mode === 'system')
    })
    await welcomeClick(app, 'input[name="welcome-theme"][value="dusk"]')
    await waitFor(async () => {
      const themes = (await view()).themes
      return Boolean(themes && themes.lightId === 'dusk' && themes.darkId === 'dusk' && themes.mode === 'system')
    })
    await welcomeClick(app, 'input[name="welcome-theme"][value="dune"]')
    await waitFor(async () => {
      const themes = (await view()).themes
      return Boolean(themes && themes.lightId === 'dune' && themes.darkId === 'dune' && themes.mode === 'system')
    })
    await welcomeClick(app, 'input[name="welcome-theme"][value="glass"]')
    await waitFor(async () => {
      const themes = (await view()).themes
      return Boolean(themes && themes.lightId === 'glass' && themes.darkId === 'glass' && themes.mode === 'system')
    })
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
  }
})

test('onboarding: choosing the tab style applies right away', async () => {
  const launched = await launchApp({ onboarding: true })
  try {
    const { app, view } = launched
    await waitFor(async () => (await view()).onboarding?.open === true)
    await waitFor(async () => (await welcomeTitle(app)) === 'Welcome to Pola')
    await welcomeClick(app, '.ui-button-primary')
    await waitFor(async () => (await welcomeCounter(app)) === 'Step 2 of 5')
    expect(await welcomeTitle(app)).toBe('Choose the tab style')
    await welcomeClick(app, 'input[name="welcome-tab-layout"][value="top"]')
    await waitFor(async () => (await view()).settings.tabLayout === 'top')
    await waitFor(async () => {
      const checked = await welcomeEval<boolean>(
        app,
        "Boolean(document.querySelector('input[name=\"welcome-tab-layout\"][value=\"top\"]:checked'))"
      )
      return checked === true
    })
    await welcomeClick(app, 'input[name="welcome-tab-layout"][value="sidebar"]')
    await waitFor(async () => (await view()).settings.tabLayout !== 'top')
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
  }
})

test('onboarding: skipping with Skip setup keeps the setup closed on the next launch', async () => {
  const launched = await launchApp({ onboarding: true })
  const userDataDir = launched.userDataDir
  try {
    const { app, view } = launched
    await waitFor(async () => (await view()).onboarding?.open === true)
    await waitFor(async () => (await welcomeTitle(app)) === 'Welcome to Pola')
    await welcomeButtonByText(app, 'Skip setup')
    await waitFor(async () => (await view()).onboarding?.open === false)
    expect((await view()).onboarding?.status).toBe('skipped')
    await app.close()

    const relaunched = await launchApp({ userDataDir, onboarding: true })
    try {
      await waitFor(async () => (await relaunched.view()).onboarding?.status === 'skipped')
      expect((await relaunched.view()).onboarding?.open).toBe(false)
      expect(await welcomeExists(relaunched.app)).toBe(false)
    } finally {
      await relaunched.app.close()
    }
  } finally {
    await cleanupUserData(userDataDir)
  }
})

test('onboarding: quitting while the setup is open shows it again', async () => {
  const launched = await launchApp({ onboarding: true })
  const userDataDir = launched.userDataDir
  try {
    const { app, view } = launched
    await waitFor(async () => (await view()).onboarding?.open === true)
    await waitFor(async () => (await welcomeTitle(app)) === 'Welcome to Pola')
    await app.close()

    const relaunched = await launchApp({ userDataDir, onboarding: true })
    try {
      await waitFor(async () => (await relaunched.view()).onboarding?.open === true)
      expect((await relaunched.view()).onboarding?.status).toBe('pending')
    } finally {
      await relaunched.app.close()
    }
  } finally {
    await cleanupUserData(userDataDir)
  }
})

test('onboarding: an existing user with data is marked preexisting and the setup stays closed', async () => {
  const launched = await launchApp()
  const userDataDir = launched.userDataDir
  try {
    const { app } = launched
    await waitFor(async () => (await launched.view()).ready === true)
    await app.close()

    const statePath = path.join(userDataDir, 'state.json')
    const state = JSON.parse(fs.readFileSync(statePath, 'utf8')) as {
      slices: Record<string, unknown>
    }
    delete state.slices.onboarding
    fs.writeFileSync(statePath, JSON.stringify(state), 'utf8')

    const relaunched = await launchApp({ userDataDir, onboarding: true })
    try {
      await waitFor(async () => (await relaunched.view()).onboarding?.status === 'preexisting')
      expect((await relaunched.view()).onboarding?.open).toBe(false)
      expect(await welcomeExists(relaunched.app)).toBe(false)
    } finally {
      await relaunched.app.close()
    }
  } finally {
    await cleanupUserData(userDataDir)
  }
})

test('onboarding: replay from Settings keeps a completed setup completed on Escape', async () => {
  const launched = await launchApp({ onboarding: true })
  try {
    const { app, page, view } = launched
    await waitFor(async () => (await view()).onboarding?.open === true)
    await waitFor(async () => (await welcomeTitle(app)) === 'Welcome to Pola')
    await welcomeClick(app, '.ui-button-primary')
    await waitFor(async () => (await welcomeCounter(app)) === 'Step 2 of 5')
    await welcomeClick(app, '.ui-button-primary')
    await waitFor(async () => (await welcomeCounter(app)) === 'Step 3 of 5')
    await welcomeClick(app, '.ui-button-primary')
    await waitFor(async () => (await welcomeCounter(app)) === 'Step 4 of 5')
    await welcomeClick(app, '.ui-button-primary')
    await waitFor(async () => (await welcomeCounter(app)) === 'Step 5 of 5')
    await welcomeClick(app, '.ui-button-primary')
    await waitFor(async () => (await view()).onboarding?.status === 'completed')

    await invokeFromPage(page, 'shell.openSettings')
    await waitFor(async () => settingsExists(app))
    await waitFor(async () => settingsHasButton(app, 'Show welcome'))
    await clickSettingsShowWelcome(app)
    await waitFor(async () => (await view()).onboarding?.open === true)
    await waitFor(async () => (await welcomeTitle(app)) === 'Welcome to Pola')

    await welcomeClickIgnoringDisposal(
      app,
      `(() => {
        const root = document.querySelector('.welcome-root')
        root?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      })()`
    )
    await waitFor(async () => (await view()).onboarding?.open === false)
    expect((await view()).onboarding?.status).toBe('completed')
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
  }
})

test('onboarding: a fresh launch without the flag keeps the setup closed', async () => {
  const launched = await launchApp()
  try {
    const { view } = launched
    await waitFor(async () => (await view()).ready === true)
    expect((await view()).onboarding?.open).toBe(false)
    expect(await welcomeExists(launched.app)).toBe(false)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
  }
})

test('onboarding: missing browsers and pending Safari access are not shown as errors in the setup or Settings', async () => {
  const homeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-e2e-home-'))
  const safariDir = path.join(homeDir, 'Library', 'Safari')
  fs.mkdirSync(safariDir, { recursive: true })
  fs.writeFileSync(path.join(safariDir, 'Bookmarks.plist'), '', { mode: 0o000 })
  const launched = await launchApp()
  try {
    const { app, page, view } = launched
    await waitFor(async () => (await view()).ready === true)
    await app.evaluate((electronModule, home: string) => {
      electronModule.app.setPath('appData', home)
      process.getBuiltinModule('node:os').homedir = () => home
    }, homeDir)
    await invokeFromPage(page, 'onboarding.open')
    const readStates = async (): Promise<string> => {
      const states = await welcomeEval<string>(
        app,
        `[...document.querySelectorAll('.import-row')].map((row) => row.dataset.importState).join(',')`
      )
      return states ?? ''
    }
    await waitFor(async () => (await readStates()) === 'missing,missing,missing,needs-access')
    expect(await welcomeEval<number>(app, `document.querySelectorAll('.import-row.has-error').length`)).toBe(0)
    expect(await welcomeText(app, '.import-row .ui-form-row-sub')).toBe('Not found on this Mac.')
    expect(await welcomeEval<number>(app, `document.querySelectorAll('.import-row button').length`)).toBe(1)
    expect(await welcomeText(app, '.import-row button')).toBe('Open System Settings')

    await invokeFromPage(page, 'shell.openSettings', { section: 'import' })
    const settings = await waitForWindow(app, '/settings/index.html')
    await expect(settings.locator('.import-row[data-import-state="missing"]')).toHaveCount(3)
    await expect(settings.locator('.import-row[data-import-state="needs-access"]')).toHaveCount(1)
    await expect(settings.locator('.import-row.has-error, .settings-error')).toHaveCount(0)
    await expect(settings.locator('.import-row button')).toHaveText([
      'Check again',
      'Check again',
      'Check again',
      'Open System Settings'
    ])
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    fs.rmSync(homeDir, { recursive: true, force: true })
  }
})
