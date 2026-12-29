import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { _electron as electron } from '@playwright/test'

const here = path.dirname(fileURLToPath(import.meta.url))
const outDir = process.env.POLA_CAPTURE_DIR || '/tmp/pola-theme-captures'
const framed = process.env.POLA_CAPTURE_FRAMED === '1'
const THEMES = ['system', 'haze', 'terminal-paper', 'high-contrast', 'dusk', 'dune', 'glass']
const MODES = ['light', 'dark']
fs.rmSync(outDir, { recursive: true, force: true })
fs.mkdirSync(outDir, { recursive: true })

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1')
  const titles = { '/page1': 'Page one', '/page2': 'Documentation', '/page3': 'Another page', '/page4': 'News' }
  const title = titles[url.pathname] ?? 'Page'
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
  res.end(`<!doctype html><html><head><title>${title}</title><style>body{font-family:-apple-system,sans-serif;padding:40px;color:#111;background:#fff}h1{font-size:26px}</style></head><body><h1>${title}</h1></body></html>`)
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const base = `http://127.0.0.1:${server.address().port}`

const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-theme-captures-'))
const app = await electron.launch({
  args: ['.', '--force-color-profile=srgb'],
  cwd: path.resolve(here, '..'),
  env: {
    ...process.env,
    POLA_E2E: '1',
    POLA_E2E_WINDOWS: 'background',
    POLA_E2E_MOTION: '0',
    POLA_USER_DATA: userData
  }
})

async function findWindow(urlPart) {
  const deadline = Date.now() + 15000
  while (Date.now() < deadline) {
    const found = app.windows().find((candidate) => candidate.url().includes(urlPart))
    if (found) {
      await found.waitForLoadState('domcontentloaded')
      return found
    }
    await wait(100)
  }
  throw new Error(`window not found: ${urlPart}`)
}

async function captureMainWindow() {
  const png = await app.evaluate(async (electron) => {
    const window = globalThis.__polaE2E.getMainWindow()
    const bounds = window.getContentBounds()
    const mainImage = await window.webContents.capturePage()
    const mainSize = mainImage.getSize()
    const scale = mainSize.width / bounds.width
    const layers = [{ x: 0, y: 0, data: mainImage.toDataURL() }]
    for (const child of window.contentView.children) {
      if (!child.webContents || !child.getVisible()) {
        continue
      }
      const childBounds = child.getBounds()
      if (childBounds.width <= 0 || childBounds.height <= 0) {
        continue
      }
      const image = await child.webContents.capturePage()
      if (image.isEmpty()) {
        continue
      }
      layers.push({ x: childBounds.x, y: childBounds.y, data: image.toDataURL() })
    }
    const width = Math.round(bounds.width * scale)
    const height = Math.round(bounds.height * scale)
    const { BrowserWindow } = electron
    const composer = new BrowserWindow({
      width,
      height,
      show: false,
      webPreferences: { offscreen: true }
    })
    await composer.loadURL('data:text/html,<canvas id="c"></canvas>')
    const payload = await composer.webContents.executeJavaScript(
      `(async () => {
        const layers = ${JSON.stringify(layers)};
        const c = document.getElementById('c');
        c.width = ${width};
        c.height = ${height};
        const ctx = c.getContext('2d');
        for (const layer of layers) {
          const img = new Image();
          img.src = layer.data;
          await img.decode();
          ctx.drawImage(img, layer.x * ${scale}, layer.y * ${scale}, img.naturalWidth, img.naturalHeight);
        }
        return c.toDataURL('image/png').split(',')[1];
      })()`
    )
    composer.destroy()
    return payload
  })
  return Buffer.from(png, 'base64')
}

async function captureNewTab() {
  const png = await app.evaluate(async (electron) => {
    const { webContents } = electron
    for (const contents of webContents.getAllWebContents()) {
      if (!contents.isDestroyed() && contents.getURL().includes('/newtab/index.html')) {
        const image = await contents.capturePage()
        if (!image.isEmpty()) {
          return image.toPNG().toString('base64')
        }
      }
    }
    return ''
  })
  if (!png) {
    return null
  }
  return Buffer.from(png, 'base64')
}

try {
  const page = await findWindow('/sidebar/index.html')
  await page.waitForLoadState('domcontentloaded')
  await wait(800)
  const invoke = (command, args) => page.evaluate((payload) => window.pola.invoke(payload.command, payload.args), { command, args })

  if (framed) {
    await invoke('shell.updateSettings', { patch: { framedContent: true } })
    await wait(300)
  }

  await invoke('tabs.create', { url: `${base}/page2` })
  await wait(400)
  let view = await app.evaluate(() => globalThis.__polaE2E.getView())
  await invoke('tabs.pinToggle', { tabId: view.activeTabId })
  await invoke('tabs.create', { url: `${base}/page1` })
  await wait(400)
  view = await app.evaluate(() => globalThis.__polaE2E.getView())
  const folderTab = view.activeTabId
  await invoke('tabs.pinToggle', { tabId: folderTab })
  await invoke('spaces.createFolder', { spaceId: view.activeSpaceId, name: 'Reading', tabId: folderTab })
  await wait(200)
  await invoke('tabs.create', { url: `${base}/page3` })
  await wait(400)
  view = await app.evaluate(() => globalThis.__polaE2E.getView())
  await invoke('tabs.makeEssential', { tabId: view.activeTabId })
  await invoke('tabs.create', { url: `${base}/page4` })
  await wait(400)
  view = await app.evaluate(() => globalThis.__polaE2E.getView())
  const unloadedTab = view.activeTabId
  await invoke('tabs.unload', { tabId: unloadedTab })
  await wait(200)
  await invoke('sidePanel.setConfig', { url: `${base}/page1`, profileId: null })
  await invoke('sidePanel.toggle')
  await wait(400)

  await invoke('shell.openSettings')
  const settings = await findWindow('/settings/index.html')
  await settings.getByRole('button', { name: 'Appearance' }).click()
  await wait(300)

  const downloadsOpening = app.waitForEvent('window')
  await invoke('downloads.togglePanel')
  const downloads = await downloadsOpening
  await downloads.waitForLoadState('domcontentloaded')

  await invoke('onboarding.open')
  const welcome = await findWindow('/welcome/index.html')
  await wait(300)
  const primary = welcome.locator('.ui-button-primary').first()
  if (await primary.count()) {
    await primary.click()
    await wait(300)
  }

  for (const theme of THEMES) {
    for (const mode of MODES) {
      await invoke('themes.select', { id: theme })
      await invoke('themes.setMode', { mode })
      await wait(500)
      const name = framed ? `${theme}-${mode}-framed` : `${theme}-${mode}`
      fs.writeFileSync(path.join(outDir, `${name}-sidebar.png`), await captureMainWindow())
      await invoke('tabs.new')
      await wait(350)
      const newTab = await captureNewTab()
      if (newTab) {
        fs.writeFileSync(path.join(outDir, `${name}-newtab.png`), newTab)
      }
      await invoke('navigation.closeNewTab', {})
      await wait(150)
      await settings.evaluate(() => document.documentElement.style.setProperty('background', 'var(--window-bg)'))
      await settings.screenshot({ path: path.join(outDir, `${name}-settings.png`) })
      await downloads.evaluate(() => document.documentElement.style.setProperty('background', 'var(--window-bg)'))
      await downloads.screenshot({ path: path.join(outDir, `${name}-downloads.png`) })
      await welcome.evaluate(() => document.documentElement.style.setProperty('background', 'var(--window-bg)'))
      await welcome.screenshot({ path: path.join(outDir, `${name}-welcome.png`) })
      console.log(`${name} captured`)
    }
  }
} finally {
  await app.close().catch(() => undefined)
  server.close()
  fs.rmSync(userData, { recursive: true, force: true })
}
console.log(`Captures saved to ${outDir}`)
process.exit(0)
