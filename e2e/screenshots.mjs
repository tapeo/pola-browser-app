import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { _electron as electron } from '@playwright/test'

const here = path.dirname(fileURLToPath(import.meta.url))
const outDir = '/tmp/pola-shots'
fs.rmSync(outDir, { recursive: true, force: true })
fs.mkdirSync(outDir, { recursive: true })

const slowBody = Buffer.alloc(1024 * 1024 * 8, 5)
const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1')
  if (url.pathname === '/slow.bin') {
    res.writeHead(200, {
      'content-type': 'application/octet-stream',
      'content-disposition': 'attachment; filename="large-archive.bin"',
      'content-length': String(slowBody.length)
    })
    let sent = 0
    const timer = setInterval(() => {
      const chunk = slowBody.subarray(sent, sent + 32768)
      if (chunk.length === 0) {
        clearInterval(timer)
        res.end()
        return
      }
      res.write(chunk)
      sent += chunk.length
    }, 120)
    req.on('close', () => clearInterval(timer))
    return
  }
  if (url.pathname === '/small.bin') {
    const body = Buffer.alloc(131072, 7)
    res.writeHead(200, {
      'content-type': 'text/plain; charset=utf-8',
      'content-disposition': 'attachment; filename="notes.txt"',
      'content-length': String(body.length)
    })
    res.end(body)
    return
  }
  if (url.pathname === '/media') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end(`<!doctype html><html><head><title>Music</title></head><body><audio id="audio" src="/tone.wav" loop></audio><script>navigator.mediaSession.setActionHandler('previoustrack', function(){}); navigator.mediaSession.setActionHandler('nexttrack', function(){}); navigator.mediaSession.metadata = new MediaMetadata({ title: 'Test track', artist: 'Test artist' })</script></body></html>`)
    return
  }
  if (url.pathname === '/tone.wav') {
    const sampleRate = 8000
    const samples = sampleRate * 8
    const buffer = Buffer.alloc(44 + samples)
    buffer.write('RIFF', 0)
    buffer.writeUInt32LE(36 + samples, 4)
    buffer.write('WAVE', 8)
    buffer.write('fmt ', 12)
    buffer.writeUInt32LE(16, 16)
    buffer.writeUInt16LE(1, 20)
    buffer.writeUInt16LE(1, 22)
    buffer.writeUInt32LE(sampleRate, 24)
    buffer.writeUInt32LE(sampleRate, 28)
    buffer.writeUInt16LE(1, 32)
    buffer.writeUInt16LE(8, 34)
    buffer.write('data', 36)
    buffer.writeUInt32LE(samples, 40)
    for (let i = 0; i < samples; i += 1) buffer[44 + i] = 128 + Math.round(80 * Math.sin((i / sampleRate) * 2 * Math.PI * 440))
    res.writeHead(200, { 'content-type': 'audio/wav', 'content-length': String(buffer.length) })
    res.end(buffer)
    return
  }
  const titles = { '/page1': 'Page one', '/page2': 'Documentation', '/page3': 'Another page', '/slow': 'Downloads' }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
  res.end(`<!doctype html><html><head><title>${titles[url.pathname] ?? 'Page'}</title><style>body{font-family:-apple-system,sans-serif;padding:40px;color:#111;background:#fff}h1{font-size:26px}</style></head><body><h1>${titles[url.pathname] ?? 'Page'}</h1></body></html>`)
})
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
const base = `http://127.0.0.1:${server.address().port}`

const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-shots-'))
const downloadsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-shots-dl-'))
const app = await electron.launch({
  args: ['.', '--autoplay-policy=no-user-gesture-required'],
  cwd: path.resolve(here, '..'),
  env: { ...process.env, POLA_E2E: '1', POLA_USER_DATA: userData }
})
const page = await app.firstWindow()
await page.waitForLoadState('domcontentloaded')
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
await wait(800)
const invoke = (command, args) => page.evaluate((p) => window.pola.invoke(p.command, p.args), { command, args })

await invoke('shell.updateSettings', { patch: { downloadDir: downloadsDir, downloadPrompt: 'never' } })
await invoke('profiles.create', { name: 'Work' })
await wait(200)
const state0 = await app.evaluate(() => globalThis.__polaE2E.getView())
const profileId = state0.profiles[0].id
const profileB = state0.profiles[1].id

await invoke('tabs.create', { url: `${base}/page2` })
await wait(500)
let v = await app.evaluate(() => globalThis.__polaE2E.getView())
const pinned = v.activeTabId
await invoke('tabs.pinToggle', { tabId: pinned })
await wait(200)
await invoke('spaces.createFolder', { spaceId: v.activeSpaceId, name: 'Reading', tabId: pinned })
await wait(200)
v = await app.evaluate(() => globalThis.__polaE2E.getView())
const folder = v.folders[0]
await invoke('tabs.create', { url: `${base}/page1` })
await wait(500)
v = await app.evaluate(() => globalThis.__polaE2E.getView())
const folderTab2 = v.activeTabId
await invoke('tabs.pinToggle', { tabId: folderTab2 })
await wait(200)
await page.evaluate((p) => window.pola.invoke('tabs.moveTab', { tabId: p.tabId, kind: 'pinned', spaceId: p.spaceId, folderId: p.folderId, beforeTabId: null }), { tabId: folderTab2, spaceId: v.activeSpaceId, folderId: folder.id })
await wait(200)
await invoke('spaces.toggleFolder', { folderId: folder.id })
await wait(200)

await invoke('tabs.create', { url: `${base}/page3` })
await wait(500)
v = await app.evaluate(() => globalThis.__polaE2E.getView())
const essentialTab = v.activeTabId
await invoke('tabs.makeEssential', { tabId: essentialTab })
await wait(200)

await invoke('tabs.create', { url: `${base}/page1` })
await wait(400)
v = await app.evaluate(() => globalThis.__polaE2E.getView())
const unloadedTab = v.activeTabId
await invoke('tabs.unload', { tabId: unloadedTab })
await wait(300)

await invoke('tabs.create', { url: `${base}/media` })
await wait(600)
v = await app.evaluate(() => globalThis.__polaE2E.getView())
const mediaTab = v.activeTabId
await app.evaluate((_e, id) => {
  const m = globalThis.__polaE2E.getTabManager()
  return m.getWebContents(id).executeJavaScript("document.getElementById('audio').play()", true)
}, mediaTab)
await wait(1300)

await invoke('tabs.create', { url: `${base}/slow` })
await wait(800)
v = await app.evaluate(() => globalThis.__polaE2E.getView())
const activeTab = v.activeTabId
await app.evaluate((_e, id) => {
  const m = globalThis.__polaE2E.getTabManager()
  return m.getWebContents(id).executeJavaScript("var a = document.createElement('a'); a.href = '/slow.bin'; document.body.appendChild(a); a.click()", true)
}, activeTab)
await wait(200)
await app.evaluate((_e, id) => {
  const m = globalThis.__polaE2E.getTabManager()
  return m.getWebContents(id).executeJavaScript("var b = document.createElement('a'); b.href = '/small.bin'; document.body.appendChild(b); b.click()", true)
}, activeTab)
await wait(700)

await invoke('sidePanel.setConfig', { url: `${base}/page1`, profileId: null })
await invoke('sidePanel.toggle')
await invoke('find.open')
await invoke('find.setQuery', { query: 'Page' })
await wait(500)

const settingsOpened = invoke('shell.openSettings')
await wait(1200)
await settingsOpened

const pages = app.windows()
const settingsPage = pages.find((p) => p.url().includes('settings'))
const downloadsPromise = app.waitForEvent('window')
await invoke('downloads.togglePanel')
const downloadsPage = await downloadsPromise
await downloadsPage.waitForLoadState('domcontentloaded')
await wait(400)

async function setTheme(theme) {
  await app.evaluate(({ nativeTheme }, value) => {
    nativeTheme.themeSource = value
  }, theme)
  await wait(300)
}

async function accent(purple) {
  for (const p of [page, settingsPage, downloadsPage]) {
    if (!p) continue
    await p.evaluate((isPurple) => {
      const root = document.documentElement
      if (isPurple) {
        root.style.setProperty('--accent', '#af52de')
        root.style.setProperty('--focus-ring', 'rgba(175, 82, 222, 0.5)')
      } else {
        root.style.removeProperty('--accent')
        root.style.removeProperty('--focus-ring')
      }
    }, purple)
  }
}

for (const theme of ['light', 'dark']) {
  for (const purple of [false, true]) {
    const label = `${theme}-${purple ? 'purple' : 'blue'}`
    await setTheme(theme)
    await accent(purple)
    await page.evaluate(() => {
      document.documentElement.style.background = 'var(--window-bg)'
    })
    await wait(300)
    await page.screenshot({ path: path.join(outDir, `sidebar-${label}.png`) })
    if (settingsPage) {
      await settingsPage.evaluate(() => {
        document.documentElement.style.background = 'var(--window-bg)'
      })
      const labels = ['Profiles', 'Side panel', 'Shortcuts', 'Extensions', 'Downloads', 'Search', 'About']
      for (const sectionLabel of labels) {
        await settingsPage.evaluate((text) => {
          const button = Array.from(document.querySelectorAll('.settings-nav-item')).find((item) => item.textContent === text)
          if (button) button.click()
        }, sectionLabel)
        await wait(200)
        const slug = sectionLabel.toLowerCase().replace(/\s+/g, '-')
        await settingsPage.screenshot({ path: path.join(outDir, `settings-${slug}-${label}.png`) })
      }
    }
    if (downloadsPage) {
      await downloadsPage.evaluate(() => {
        document.documentElement.style.background = 'var(--window-bg)'
      })
      await wait(200)
      await downloadsPage.screenshot({ path: path.join(outDir, `downloads-${label}.png`) })
    }
  }
}

await setTheme('light')
await app.close()
server.close()
fs.rmSync(userData, { recursive: true, force: true })
fs.rmSync(downloadsDir, { recursive: true, force: true })
console.log(`Screenshots saved to ${outDir}`)
process.exit(0)
