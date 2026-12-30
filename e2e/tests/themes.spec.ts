import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { expect, test } from '@playwright/test'

import { cleanupUserData, invokeFromPage, launchApp, waitFor, waitForWindow, type LaunchedApp } from '../harness/app'

async function readVar(page: import('@playwright/test').Page, name: string): Promise<string> {
  return page.evaluate((variable) => {
    return getComputedStyle(document.documentElement).getPropertyValue(variable).trim()
  }, name)
}

test('themes: json file, light and dark slots, live reload, errors, system reset, create', async () => {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-themes-'))
  const themesDir = path.join(userDataDir, 'themes')
  fs.mkdirSync(themesDir, { recursive: true })
  const themePath = path.join(themesDir, 'test.json')
  fs.writeFileSync(
    themePath,
    JSON.stringify({
      version: 1,
      name: 'Test',
      appearance: 'dark',
      base: { accent: '#ff0000' },
      metrics: { 'radius-md': 12 },
      css:
        "[data-part='tab-row'] { position: relative; }\n[data-part='tab-row'][data-active='true']::before { content: ''; position: absolute; left: 0; top: 0.25rem; bottom: 0.25rem; width: 0.1875rem; border-radius: var(--radius-xs); background: var(--accent); }"
    }),
    'utf8'
  )
  const launched = await launchApp({ userDataDir })
  try {
    const { page, view, app } = launched
    expect((await view()).themes?.resolvedId).toBe('system')
    const opened = (await invokeFromPage(page, 'tabs.create', { url: 'about:blank' })) as { ok: boolean }
    expect(opened.ok).toBe(true)
    await expect.poll(async () => page.locator("[data-part='tab-row'][data-active='true']").count()).toBeGreaterThan(0)
    await expect.poll(async () => page.locator("[data-part='url-bar']").count()).toBeGreaterThan(0)
    const selected = await invokeFromPage(page, 'themes.select', { id: 'test', slot: 'dark' })
    expect((selected as { ok: boolean }).ok).toBe(true)
    const mode = await invokeFromPage(page, 'themes.setMode', { mode: 'dark' })
    expect((mode as { ok: boolean }).ok).toBe(true)
    await expect.poll(async () => readVar(page, '--accent')).toBe('#ff0000')
    await expect.poll(async () => readVar(page, '--radius-md')).toBe('12px')
    await expect.poll(async () => page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark')
    await expect.poll(async () => page.evaluate(() => document.documentElement.dataset.themeId)).toBe('test')
    await expect.poll(async () => app.evaluate(({ nativeTheme }) => nativeTheme.themeSource)).toBe('dark')
    await expect
      .poll(async () =>
        page.evaluate(() => {
          const row = document.querySelector("[data-part='tab-row'][data-active='true']")
          if (!row) {
            return ''
          }
          return getComputedStyle(row, '::before').backgroundColor
        })
      )
      .toBe('rgb(255, 0, 0)')

    fs.writeFileSync(
      themePath,
      JSON.stringify({
        version: 1,
        name: 'Test',
        appearance: 'dark',
        base: { accent: '#00ff00' },
        metrics: { 'radius-md': 12 }
      }),
      'utf8'
    )
    await expect.poll(async () => readVar(page, '--accent'), { timeout: 10000 }).toBe('#00ff00')

    fs.writeFileSync(themePath, '{ not json', 'utf8')
    await waitFor(async () => {
      const current = await view()
      const theme = current.themes?.themes.find((item) => item.id === 'test')
      return Boolean(theme && theme.status === 'error')
    })
    expect(await readVar(page, '--accent')).toBe('#00ff00')

    fs.writeFileSync(
      themePath,
      JSON.stringify({
        version: 1,
        name: 'Test',
        appearance: 'dark',
        base: { accent: '#00ff00' },
        metrics: { 'radius-md': 12 }
      }),
      'utf8'
    )
    await waitFor(async () => {
      const current = await view()
      const theme = current.themes?.themes.find((item) => item.id === 'test')
      return Boolean(theme && theme.status === 'ok')
    })
    const rejected = await invokeFromPage(page, 'themes.select', { id: 'test', slot: 'light' })
    expect((rejected as { ok: boolean }).ok).toBe(false)
    expect(String((rejected as { error?: string }).error)).toContain('does not support light mode')

    const lightSelected = await invokeFromPage(page, 'themes.select', { id: 'terminal-paper', slot: 'light' })
    expect((lightSelected as { ok: boolean }).ok).toBe(true)
    const lightMode = await invokeFromPage(page, 'themes.setMode', { mode: 'light' })
    expect((lightMode as { ok: boolean }).ok).toBe(true)
    await expect.poll(async () => app.evaluate(({ nativeTheme }) => nativeTheme.themeSource)).toBe('light')
    await expect.poll(async () => readVar(page, '--accent')).toBe('#3a6b4c')
    await expect.poll(async () => page.evaluate(() => document.documentElement.dataset.theme)).toBe('light')
    await expect.poll(async () => page.evaluate(() => document.documentElement.dataset.themeId)).toBe('terminal-paper')

    const darkMode = await invokeFromPage(page, 'themes.setMode', { mode: 'dark' })
    expect((darkMode as { ok: boolean }).ok).toBe(true)
    await expect.poll(async () => app.evaluate(({ nativeTheme }) => nativeTheme.themeSource)).toBe('dark')
    await expect.poll(async () => readVar(page, '--accent')).toBe('#00ff00')
    await expect.poll(async () => page.evaluate(() => document.documentElement.dataset.themeId)).toBe('test')

    const reset = await invokeFromPage(page, 'themes.select', { id: 'system' })
    expect((reset as { ok: boolean }).ok).toBe(true)
    const systemMode = await invokeFromPage(page, 'themes.setMode', { mode: 'system' })
    expect((systemMode as { ok: boolean }).ok).toBe(true)
    await expect.poll(async () => app.evaluate(({ nativeTheme }) => nativeTheme.themeSource)).toBe('system')
    await expect.poll(async () => page.evaluate(() => document.documentElement.dataset.themeId)).toBe('system')

    const created = await invokeFromPage(page, 'themes.create')
    expect((created as { ok: boolean }).ok).toBe(true)
    expect(fs.existsSync(path.join(themesDir, 'my-theme.json'))).toBe(true)
    expect(fs.existsSync(path.join(themesDir, 'theme.schema.json'))).toBe(true)
    const guidePath = path.join(themesDir, 'design.md')
    expect(fs.existsSync(guidePath)).toBe(true)
    const guideText = fs.readFileSync(guidePath, 'utf8')
    expect(guideText.startsWith('# Pola theme guide')).toBe(true)
    const guideResult = (await invokeFromPage(page, 'themes.guide')) as { ok: boolean; result?: string }
    expect(guideResult.ok).toBe(true)
    expect(guideResult.result).toBe(guideText)
    const savedClipboard = await app.evaluate(({ clipboard }) => clipboard.readText())
    try {
      const copied = (await invokeFromPage(page, 'themes.copyGuide')) as { ok: boolean }
      expect(copied.ok).toBe(true)
      const clipboardText = await app.evaluate(({ clipboard }) => clipboard.readText())
      expect(clipboardText).toBe(guideText)
    } finally {
      await app.evaluate(({ clipboard }, text) => {
        clipboard.writeText(text)
      }, savedClipboard)
    }
    const finalView = await view()
    expect(finalView.themes?.lightId).toBe('my-theme')
    expect(finalView.themes?.darkId).toBe('my-theme')
  } finally {
    await launched.app.close()
    await cleanupUserData(userDataDir)
  }
})

test('themes: paste JSON', async () => {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-themes-paste-'))
  const themesDir = path.join(userDataDir, 'themes')
  const launched = await launchApp({ userDataDir })
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'shell.openSettings')
    const settings = await waitForWindow(app, '/settings/index.html')
    await settings.getByRole('button', { name: 'Appearance' }).click()
    await settings.getByRole('button', { name: 'Paste JSON' }).click()
    const area = settings.getByLabel('Theme JSON')
    await area.fill(JSON.stringify({ version: 1, name: 'Pasted', base: { accent: '#00ff00' } }))
    await settings.getByRole('button', { name: 'Add theme' }).click()
    await expect.poll(() => fs.existsSync(path.join(themesDir, 'pasted.json'))).toBe(true)
    await expect(settings.getByText('Added "Pasted" and selected it.')).toBeVisible()
    await expect.poll(async () => (await view()).themes?.lightId).toBe('pasted')
    await expect.poll(async () => (await view()).themes?.darkId).toBe('pasted')
    await expect.poll(async () => readVar(settings, '--accent')).toBe('#00ff00')

    await settings.getByRole('button', { name: 'Paste JSON' }).click()
    await area.fill('{ nope')
    await settings.getByRole('button', { name: 'Add theme' }).click()
    await expect(settings.getByText('Theme not added.')).toBeVisible()
    let themeFiles = fs.readdirSync(themesDir).filter((name) => name.endsWith('.json') && name !== 'theme.schema.json')
    expect(themeFiles).toEqual(['pasted.json'])
    await settings.getByRole('button', { name: 'Cancel' }).click()

    await settings.getByRole('button', { name: 'Paste JSON' }).click()
    await area.fill(JSON.stringify({ version: 1, name: 'Pasted', base: { accent: '#ff0000' } }))
    await settings.getByRole('button', { name: 'Add theme' }).click()
    await expect(settings.getByText(/already exists/)).toBeVisible()
    await settings.getByRole('button', { name: 'Keep both' }).click()
    await expect.poll(() => fs.existsSync(path.join(themesDir, 'pasted-2.json'))).toBe(true)
    await expect(settings.getByText('Added "Pasted" and selected it.')).toBeVisible()

    await settings.getByRole('button', { name: 'Paste JSON' }).click()
    await area.fill(JSON.stringify({ version: 1, name: 'Pasted', base: { accent: '#ff0000' } }))
    await settings.getByRole('button', { name: 'Add theme' }).click()
    await settings.getByRole('button', { name: 'Replace' }).click()
    await expect.poll(async () => readVar(settings, '--accent')).toBe('#ff0000')
    await expect.poll(async () => (await view()).themes?.lightId).toBe('pasted')
    themeFiles = fs.readdirSync(themesDir).filter((name) => name.endsWith('.json') && name !== 'theme.schema.json')
    expect(themeFiles.sort()).toEqual(['pasted-2.json', 'pasted.json'])

    await settings.getByRole('button', { name: 'Theme guide' }).click()
    const guideArea = settings.getByLabel('Theme guide (design.md)')
    await expect(guideArea).toBeVisible()
    const guideText = fs.readFileSync(path.join(themesDir, 'design.md'), 'utf8')
    await expect.poll(async () => guideArea.inputValue(), { timeout: 10000 }).toBe(guideText)
    const savedClipboard = await app.evaluate(({ clipboard }) => clipboard.readText())
    try {
      await settings.getByRole('button', { name: 'Copy design.md' }).click()
      await expect(settings.getByText('Copied design.md to the clipboard.')).toBeVisible()
      const clipboardText = await app.evaluate(({ clipboard }) => clipboard.readText())
      expect(clipboardText).toBe(guideText)
    } finally {
      await app.evaluate(({ clipboard }, text) => {
        clipboard.writeText(text)
      }, savedClipboard)
    }
    await settings.getByRole('button', { name: 'Close' }).click()
    await expect(guideArea).toHaveCount(0)
  } finally {
    await launched.app.close()
    await cleanupUserData(userDataDir)
  }
})

test('themes: custom css switch, badge and css recipes', async () => {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-themes-css-'))
  const themesDir = path.join(userDataDir, 'themes')
  const launched = await launchApp({ userDataDir })
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'shell.openSettings')
    const settings = await waitForWindow(app, '/settings/index.html')
    await settings.getByRole('button', { name: 'Appearance' }).click()
    expect((await view()).themes?.customCss).toBe(true)
    const selected = await invokeFromPage(page, 'themes.select', { id: 'high-contrast', slot: 'light' })
    expect((selected as { ok: boolean }).ok).toBe(true)
    const mode = await invokeFromPage(page, 'themes.setMode', { mode: 'light' })
    expect((mode as { ok: boolean }).ok).toBe(true)
    const dossierBadge = settings.getByRole('group', { name: 'High contrast' }).locator('.theme-badge')
    await expect(dossierBadge).toHaveText('CSS')
    await expect(dossierBadge).toHaveAttribute('title', 'This theme uses custom CSS')
    await expect
      .poll(async () => settings.evaluate(() => document.getElementById('pola-theme-css')?.textContent ?? ''))
      .toContain("var(--selection-ring-width) var(--accent)")

    const cssSwitch = settings.getByRole('switch', { name: 'Custom theme CSS' })
    await cssSwitch.click()
    await expect.poll(async () => (await view()).themes?.customCss).toBe(false)
    await expect(dossierBadge).toHaveAttribute('title', 'This theme uses custom CSS, which is turned off')
    await expect(dossierBadge).toHaveClass(/off/)
    await expect
      .poll(async () => settings.evaluate(() => document.getElementById('pola-theme-css')?.textContent ?? ''))
      .not.toContain("var(--selection-ring-width) var(--accent)")
    await cssSwitch.click()
    await expect.poll(async () => (await view()).themes?.customCss).toBe(true)
    await expect(dossierBadge).toHaveAttribute('title', 'This theme uses custom CSS')
    await expect
      .poll(async () => settings.evaluate(() => document.getElementById('pola-theme-css')?.textContent ?? ''))
      .toContain("var(--selection-ring-width) var(--accent)")

    const arrayCss = [
      "[data-part='tab-row'] { position: relative; }",
      "[data-part='tab-row'][data-active='true']::before { content: ''; }"
    ]
    await settings.getByRole('button', { name: 'Paste JSON' }).click()
    const area = settings.getByLabel('Theme JSON')
    await area.fill(JSON.stringify({ version: 1, name: 'Array CSS', base: { accent: '#00ff00' }, css: arrayCss }))
    await expect(settings.locator('[role="note"]')).toContainText('This theme includes custom CSS.')
    await settings.getByRole('button', { name: 'Add theme' }).click()
    await expect(settings.getByText('Added "Array CSS" and selected it. It uses custom CSS.')).toBeVisible()
    await expect.poll(() => fs.existsSync(path.join(themesDir, 'array-css.json'))).toBe(true)
    const written = JSON.parse(fs.readFileSync(path.join(themesDir, 'array-css.json'), 'utf8')) as { css: unknown }
    expect(written.css).toEqual(arrayCss)

    await settings.getByRole('button', { name: 'Theme guide' }).click()
    const recipeSelect = settings.getByLabel('CSS recipe', { exact: true })
    await expect(recipeSelect).toBeVisible()
    await expect.poll(async () => recipeSelect.locator('option').count(), { timeout: 10000 }).toBe(11)
    await recipeSelect.selectOption({ label: 'Glow on the active tab' })
    const preview = settings.getByLabel('CSS recipe preview')
    await expect(preview).toHaveValue("[data-part='tab-row'][data-active='true'] {\n  box-shadow: inset 0 0 0 var(--ring-width) var(--accent);\n}")
    const recipesResult = (await invokeFromPage(page, 'themes.recipes')) as {
      ok: boolean
      result?: { title: string; css: string }[]
    }
    expect(recipesResult.ok).toBe(true)
    const glow = recipesResult.result?.find((recipe) => recipe.title === 'Glow on the active tab')
    expect(glow).toBeDefined()
    const savedClipboard = await app.evaluate(({ clipboard }) => clipboard.readText())
    try {
      await settings.getByRole('button', { name: 'Copy CSS' }).click()
      await expect(settings.getByText('Copied "Glow on the active tab" as CSS.')).toBeVisible()
      expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toBe(glow?.css)
      await settings.getByRole('button', { name: 'Copy as JSON array' }).click()
      await expect(
        settings.getByText('Copied "Glow on the active tab" as a JSON array. Paste it as the value of "css".')
      ).toBeVisible()
      const copiedArray = JSON.parse(await app.evaluate(({ clipboard }) => clipboard.readText())) as string[]
      expect(copiedArray).toEqual((glow?.css ?? '').split('\n'))
    } finally {
      await app.evaluate(({ clipboard }, text) => {
        clipboard.writeText(text)
      }, savedClipboard)
    }
    await settings.getByRole('button', { name: 'Close' }).first().click()

    const paper = (await invokeFromPage(page, 'themes.select', { id: 'terminal-paper', slot: 'light' })) as { ok: boolean }
    expect(paper.ok).toBe(true)
    const haze = (await invokeFromPage(page, 'themes.select', { id: 'haze', slot: 'light' })) as { ok: boolean }
    expect(haze.ok).toBe(true)
    await expect
      .poll(async () => {
        const themes = (await view()).themes?.themes ?? []
        const checked = themes.filter(
          (theme) => theme.id === 'terminal-paper' || theme.id === 'high-contrast' || theme.id === 'haze' || theme.id === 'dusk' || theme.id === 'dune' || theme.id === 'glass'
        )
        return checked.length === 6 && checked.every((theme) => theme.status === 'ok' && theme.issues.length === 0)
      })
      .toBe(true)
  } finally {
    await launched.app.close()
    await cleanupUserData(userDataDir)
  }
})

test('themes: cards apply a theme to one slot or to every supported slot', async () => {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-themes-slider-'))
  const launched = await launchApp({ userDataDir })
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'themes.setMode', { mode: 'light' })
    await invokeFromPage(page, 'shell.openSettings')
    const settings = await waitForWindow(app, '/settings/index.html')
    await settings.getByRole('button', { name: 'Appearance' }).click()
    await expect(settings.getByRole('radiogroup', { name: 'Appearance' }).getByRole('radio')).toHaveCount(3)
    await expect(settings.getByRole('radio', { name: 'Light' })).toBeChecked()
    const glassCard = settings.getByRole('group', { name: 'Glass' })
    await expect(glassCard.getByRole('button', { name: 'Use Glass for light mode' })).toBeVisible()
    await expect(glassCard.locator('.theme-orb')).toHaveCount(2)
    await expect(glassCard.locator('.theme-orb-badge')).toHaveCount(2)

    await glassCard.getByRole('button', { name: 'Use Glass for light mode' }).click()
    await expect.poll(async () => (await view()).themes?.lightId).toBe('glass')
    expect((await view()).themes?.darkId).toBe('system')
    await expect
      .poll(async () =>
        settings.evaluate(() => {
          const tracks = [...document.querySelectorAll('.ui-switch')]
          if (tracks.length === 0) {
            return false
          }
          for (const track of tracks) {
            const knob = track.querySelector('.ui-switch-knob')
            if (!knob) {
              continue
            }
            const t = track.getBoundingClientRect()
            if (t.width < 36) {
              return false
            }
            const k = knob.getBoundingClientRect()
            const nearest = Math.min(k.left - t.left, t.right - k.right)
            if (Math.abs(k.top - t.top - (t.bottom - k.bottom)) > 1) {
              return false
            }
            if (Math.abs(nearest - (k.top - t.top)) > 1) {
              return false
            }
          }
          return true
        })
      )
      .toBe(true)

    const paperCard = settings.getByRole('group', { name: 'Terminal Paper' })
    await paperCard.getByRole('button', { name: 'Use Terminal Paper', exact: true }).click()
    await expect.poll(async () => (await view()).themes?.lightId).toBe('terminal-paper')
    await expect.poll(async () => (await view()).themes?.darkId).toBe('terminal-paper')

    await invokeFromPage(page, 'themes.create')
    await expect.poll(async () => (await view()).themes?.lightId).toBe('my-theme')
    await expect.poll(async () => (await view()).themes?.darkId).toBe('my-theme')
    await expect(settings.getByRole('group', { name: 'My theme' })).toBeVisible()

    await settings.locator('input[name="appearance-mode"][value="dark"]').click({ force: true })
    await expect.poll(async () => (await view()).themes?.mode).toBe('dark')
  } finally {
    await launched.app.close()
    await cleanupUserData(userDataDir)
  }
})

test('themes: a single-mode theme stays in its slot and does not change the appearance', async () => {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-themes-single-mode-'))
  const themesDir = path.join(userDataDir, 'themes')
  fs.mkdirSync(themesDir, { recursive: true })
  fs.writeFileSync(
    path.join(themesDir, 'night-only.json'),
    JSON.stringify({ version: 1, name: 'Night Only', appearance: 'dark', base: { accent: '#ff8800' } }),
    'utf8'
  )
  const launched = await launchApp({ userDataDir })
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'themes.setMode', { mode: 'light' })
    await invokeFromPage(page, 'shell.openSettings')
    const settings = await waitForWindow(app, '/settings/index.html')
    await settings.getByRole('button', { name: 'Appearance' }).click()
    const nightCard = settings.getByRole('group', { name: 'Night Only' })
    await expect(nightCard.locator('.theme-orb')).toHaveCount(1)
    await expect(nightCard.getByRole('button', { name: 'Use Night Only for light mode' })).toHaveCount(0)
    const darkOrb = nightCard.getByRole('button', { name: 'Use Night Only for dark mode' })
    await expect(darkOrb).toBeVisible()

    await darkOrb.click()
    await expect.poll(async () => (await view()).themes?.darkId).toBe('night-only')
    expect((await view()).themes?.lightId).toBe('system')
    expect((await view()).themes?.mode).toBe('light')
    await expect.poll(async () => app.evaluate(({ nativeTheme }) => nativeTheme.themeSource)).toBe('light')
    await expect.poll(async () => app.evaluate(({ nativeTheme }) => nativeTheme.shouldUseDarkColors)).toBe(false)
    await expect(darkOrb).toHaveAttribute('aria-pressed', 'true')
    await expect(settings.locator('.theme-notice')).toContainText(
      'The dark theme is now Night Only. It applies when dark mode is active.'
    )

    await settings.locator('input[name="appearance-mode"][value="dark"]').click({ force: true })
    await expect.poll(async () => (await view()).themes?.mode).toBe('dark')
    await expect.poll(async () => page.evaluate(() => document.documentElement.dataset.themeId)).toBe('night-only')
    await expect.poll(async () => app.evaluate(({ nativeTheme }) => nativeTheme.themeSource)).toBe('dark')
    await expect.poll(async () => app.evaluate(({ nativeTheme }) => nativeTheme.shouldUseDarkColors)).toBe(true)

    const glassCard = settings.getByRole('group', { name: 'Glass' })
    await glassCard.getByRole('button', { name: 'Use Glass for light mode' }).click()
    await expect.poll(async () => (await view()).themes?.lightId).toBe('glass')
    expect((await view()).themes?.darkId).toBe('night-only')
    await glassCard.getByRole('button', { name: 'Use Glass for dark mode' }).click()
    await expect.poll(async () => (await view()).themes?.darkId).toBe('glass')
    expect((await view()).themes?.lightId).toBe('glass')
  } finally {
    await launched.app.close()
    await cleanupUserData(userDataDir)
  }
})

test('themes: a right sidebar theme survives a restart', async () => {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-themes-right-'))
  const themesDir = path.join(userDataDir, 'themes')
  fs.mkdirSync(themesDir, { recursive: true })
  fs.writeFileSync(
    path.join(themesDir, 'right.json'),
    JSON.stringify({ version: 1, name: 'Right', layout: { 'sidebar-position': 'right' } }),
    'utf8'
  )
  try {
    const first = await launchApp({ userDataDir })
    try {
      for (const slot of ['light', 'dark']) {
        const selected = await invokeFromPage(first.page, 'themes.select', { id: 'right', slot })
        expect((selected as { ok: boolean }).ok).toBe(true)
      }
    } finally {
      await first.app.close()
    }
    const second = await launchApp({ userDataDir })
    try {
      await expect.poll(async () => second.page.evaluate(() => document.documentElement.dataset.sidebarSide)).toBe('right')
    } finally {
      await second.app.close()
    }
  } finally {
    await cleanupUserData(userDataDir)
  }
})

test('themes: removing a user theme asks first and falls back to System', async () => {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-themes-remove-'))
  const themesDir = path.join(userDataDir, 'themes')
  fs.mkdirSync(themesDir, { recursive: true })
  fs.writeFileSync(path.join(themesDir, 'night.json'), JSON.stringify({ version: 1, name: 'Night', appearance: 'dark' }), 'utf8')
  fs.writeFileSync(path.join(themesDir, 'broken.json'), '{ not json', 'utf8')
  const answer = async (launched: LaunchedApp, response: number): Promise<void> => {
    await launched.app.evaluate((_electron, message) => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as { setDialogStub: (stub: { message: number }) => void }
      hook.setDialogStub({ message })
    }, response)
  }
  try {
    const first = await launchApp({ userDataDir })
    try {
      const { page, view, app } = first
      await invokeFromPage(page, 'themes.setMode', { mode: 'light' })
      await invokeFromPage(page, 'themes.select', { id: 'night', slot: 'dark' })
      await expect.poll(async () => (await view()).themes?.darkId).toBe('night')
      await invokeFromPage(page, 'shell.openSettings', { section: 'appearance' })
      const settings = await waitForWindow(app, '/settings/index.html')
      const details = (name: string) => settings.getByRole('group', { name })

      await answer(first, 1)
      await details('Night').getByRole('button', { name: 'Remove' }).click()
      expect(fs.existsSync(path.join(themesDir, 'night.json'))).toBe(true)
      expect((await view()).themes?.darkId).toBe('night')

      await answer(first, 0)
      await details('broken').getByRole('button', { name: 'Remove' }).click()
      await expect.poll(() => fs.existsSync(path.join(themesDir, 'broken.json'))).toBe(false)
      await expect(details('broken')).toHaveCount(0)

      await details('Night').getByRole('button', { name: 'Remove' }).click()
      await expect.poll(() => fs.existsSync(path.join(themesDir, 'night.json'))).toBe(false)
      await expect.poll(async () => (await view()).themes?.darkId).toBe('system')
      expect((await view()).themes?.mode).toBe('light')
      await expect(details('Night')).toHaveCount(0)
      await expect(details('System').getByRole('button', { name: 'Remove' })).toHaveCount(0)
      const builtin = await invokeFromPage(page, 'themes.remove', { id: 'haze' })
      expect((builtin as { ok: boolean }).ok).toBe(false)
    } finally {
      await first.app.close()
    }
    const second = await launchApp({ userDataDir })
    try {
      const themes = (await second.view()).themes
      expect([themes?.mode, themes?.lightId, themes?.darkId]).toEqual(['light', 'system', 'system'])
    } finally {
      await second.app.close()
    }
  } finally {
    await cleanupUserData(userDataDir)
  }
})
