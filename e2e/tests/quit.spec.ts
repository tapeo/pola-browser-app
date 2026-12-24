import { _electron as electron, test, expect } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import type { AddressInfo } from 'node:net'
import { cleanupUserData, deferEvaluate, invokeFromPage } from '../harness/app'

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms))

async function sidebarPage(app: ElectronApplication): Promise<Page> {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const page = app.windows().find((candidate) => candidate.url().includes('/sidebar/index.html'))
    if (page) {
      return page
    }
    await sleep(50)
  }
  throw new Error('sidebar page not found')
}

// Quitting while pages are still alive used to throw "TabManager not initialized" from the link preview
// state listener, which the page calls synchronously; the error showed the dialog on quit. The pages here
// keep navigating, so they ask for that state while the app quits. Every uncaught error is written to a
// file until the process ends.
test('quit: pages still navigating raise no uncaught exception', async () => {
  const server = http.createServer((_request, response) => {
    response.setHeader('content-type', 'text/html')
    response.end('<title>x</title><script>setTimeout(() => { location.href = "/?" + Math.random() }, 5)</script>')
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as AddressInfo
  const url = `http://127.0.0.1:${port}/`
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-e2e-'))
  const logDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-quit-'))
  const errorLog = path.join(logDir, 'uncaught.log')
  const app = await electron.launch({
    args: ['.'],
    cwd: path.resolve(__dirname, '../..'),
    env: {
      ...process.env,
      POLA_E2E: '1',
      POLA_E2E_WINDOWS: 'background',
      POLA_E2E_ONBOARDING: '0',
      POLA_E2E_MOTION: '0',
      POLA_USER_DATA: userDataDir,
      ELECTRON_ENABLE_LOGGING: '0'
    }
  })
  deferEvaluate(app)
  try {
    const page = await sidebarPage(app)
    await page.waitForLoadState('domcontentloaded')
    await sleep(500)
    for (let index = 0; index < 4; index += 1) {
      await invokeFromPage(page, 'tabs.create', { url })
    }
    await sleep(150)

    await app.evaluate((_electron, file: string) => {
      const nodeFs = process.mainModule?.require('node:fs') as typeof import('node:fs')
      process.on('uncaughtException', (error) => {
        nodeFs.appendFileSync(file, `${error.stack ?? error.message}\n`)
      })
    }, errorLog)

    const exited = new Promise<void>((resolve) => app.process().once('exit', () => resolve()))
    await app.evaluate(({ app: electronApp }) => {
      setTimeout(() => electronApp.quit(), 0)
    })
    await Promise.race([exited, sleep(15000)])

    const logged = fs.existsSync(errorLog) ? fs.readFileSync(errorLog, 'utf8') : ''
    expect(logged).toBe('')
  } finally {
    await app.close().catch(() => undefined)
    await cleanupUserData(userDataDir)
    server.closeAllConnections()
    await new Promise<void>((resolve) => server.close(() => resolve()))
    fs.rmSync(logDir, { recursive: true, force: true })
  }
})
