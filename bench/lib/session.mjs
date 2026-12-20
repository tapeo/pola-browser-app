import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { CDP, connectPage, isPolaSidebar, waitForCDP, waitPolaReady, waitPolaSidebar } from './cdp.mjs'
import { getFreePort, stopBrowser } from './process.mjs'
import { sleep } from './stats.mjs'

export function urlMatcher(url) {
  return (target) => {
    if (isPolaSidebar(target)) {
      return false
    }
    if (url === 'about:blank') {
      return target.url === 'about:blank' || target.url === ''
    }
    return target.url.includes(url)
  }
}

export async function openSession(browser, options = {}) {
  const { initialUrl = null, settleMs = 0, connectInitialPage = true, timeoutMs = 30000 } = options
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `pola-bench-${browser.id}-`))
  const port = await getFreePort()
  const proc = browser.spawn({
    dir,
    port,
    openUrl: browser.id === 'pola' ? null : initialUrl
  })
  const session = {
    browser,
    dir,
    port,
    proc,
    version: null,
    browserCdp: null,
    sidebarCdp: null,
    pageCdp: null,
    initialTabId: null,
    async stop(removeDir = true) {
      if (session.pageCdp) {
        session.pageCdp.close()
        session.pageCdp = null
      }
      if (session.sidebarCdp) {
        session.sidebarCdp.close()
        session.sidebarCdp = null
      }
      if (session.browserCdp) {
        session.browserCdp.close()
        session.browserCdp = null
      }
      await stopBrowser(proc, dir, true)
      if (removeDir) {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    }
  }
  try {
    const cdpInfo = await waitForCDP(port, timeoutMs)
    session.version = cdpInfo.version
    if (browser.id === 'pola') {
      session.sidebarCdp = await waitPolaSidebar(port, timeoutMs)
      await waitPolaReady(session.sidebarCdp)
      if (initialUrl) {
        session.initialTabId = await browser.openTab(session, initialUrl)
      }
    } else {
      session.browserCdp = new CDP(cdpInfo.version.webSocketDebuggerUrl)
      await session.browserCdp.connect()
    }
    if (settleMs > 0) {
      await sleep(settleMs)
    }
    if (initialUrl && connectInitialPage) {
      const page = await connectPage(port, urlMatcher(initialUrl), timeoutMs)
      session.pageCdp = page.cdp
    }
    return session
  } catch (error) {
    await session.stop()
    throw error
  }
}

export async function connectSessionPage(session, url, timeoutMs = 30000) {
  const page = await connectPage(session.port, urlMatcher(url), timeoutMs)
  return page
}

export async function createSessionTab(browser, session, url) {
  const tabId = await browser.openTab(session, url)
  return tabId
}

export async function closeSessionTab(browser, session, tabId) {
  await browser.closeTab(session, tabId)
}

export async function waitForSeconds(seconds) {
  await sleep(seconds * 1000)
}
