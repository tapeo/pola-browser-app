import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { CDP, listTargets, waitForCDP, waitPolaReady, waitPolaSidebar } from '../lib/cdp.mjs'
import { getFreePort, stopBrowser } from '../lib/process.mjs'
import { sleep } from '../lib/stats.mjs'

async function closeReadyTargets(browser, session, token) {
  if (browser.id === 'pola') {
    return
  }
  const targets = await listTargets(session.port).catch(() => [])
  for (const target of targets) {
    if (target.type === 'page' && target.url.includes(token)) {
      await session.browserCdp.send('Target.closeTarget', { targetId: target.id }).catch(() => undefined)
    }
  }
}

async function measureLaunch(browser, server, options) {
  const { dir, phase, index, closeTabAfter } = options
  const token = `${browser.id}_${phase}_${index}_${Date.now().toString(36)}`
  const url = `${server.baseUrl}/ready.html?id=${token}`
  const dclPromise = server.waitBeacon(`dcl_${token}`)
  const paintPromise = server.waitBeacon(`paint_${token}`)
  const startedAt = performance.now()
  const port = await getFreePort()
  const proc = browser.spawn({
    dir,
    port,
    openUrl: browser.id === 'pola' ? null : url
  })
  const session = {
    browser,
    dir,
    port,
    browserCdp: null,
    sidebarCdp: null
  }
  try {
    const cdpInfo = await waitForCDP(port, 30000)
    let sidebarHtmlMs = null
    let shellReadyMs = null
    let tabId = null
    if (browser.id === 'pola') {
      session.sidebarCdp = await waitPolaSidebar(port, 30000)
      sidebarHtmlMs = Number((performance.now() - startedAt).toFixed(2))
      await waitPolaReady(session.sidebarCdp)
      shellReadyMs = Number((performance.now() - startedAt).toFixed(2))
      tabId = await browser.openTab(session, url)
      let loaded = false
      dclPromise.then(() => {
        loaded = true
      }).catch(() => undefined)
      for (let attempt = 0; attempt < 50 && !loaded; attempt += 1) {
        await sleep(30)
        if (loaded) {
          break
        }
        const targets = await listTargets(port).catch(() => [])
        if (targets.some((target) => target.url && target.url.includes(token))) {
          break
        }
        await browser.closeTab(session, tabId).catch(() => undefined)
        tabId = await browser.openTab(session, url)
      }
    } else {
      session.browserCdp = new CDP(cdpInfo.version.webSocketDebuggerUrl)
      await session.browserCdp.connect()
    }
    const [dclTimestamp, paintTimestamp] = await Promise.all([dclPromise, paintPromise])
    if (closeTabAfter) {
      if (browser.id === 'pola' && tabId) {
        await browser.closeTab(session, tabId)
      } else {
        await closeReadyTargets(browser, session, token)
      }
      await sleep(150)
    }
    return {
      cdpReadyMs: Number(cdpInfo.ms.toFixed(2)),
      sidebarHtmlMs,
      shellReadyMs,
      firstPageDclMs: Number((dclTimestamp - startedAt).toFixed(2)),
      firstPagePaintMs: Number((paintTimestamp - startedAt).toFixed(2))
    }
  } finally {
    if (session.sidebarCdp) {
      session.sidebarCdp.close()
    }
    if (session.browserCdp) {
      session.browserCdp.close()
    }
    await stopBrowser(proc, dir, true)
  }
}

export async function runLaunchSuite(context) {
  const { browsers, server, quick, log } = context
  const iterations = quick ? 3 : 7
  const cold = {}
  const warm = {}
  const errors = []
  for (const browser of browsers) {
    cold[browser.id] = []
    warm[browser.id] = []
  }

  log('suite launch: cold profile')
  for (const browser of browsers) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `pola-bench-cold-warmup-${browser.id}-`))
    try {
      await measureLaunch(browser, server, {
        dir,
        phase: 'warmup_cold',
        index: 0,
        closeTabAfter: false
      })
    } catch (error) {
      errors.push({ browser: browser.id, phase: 'warmup_cold', message: error.message })
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }
  for (let index = 0; index < iterations; index += 1) {
    const order = index % 2 === 0 ? browsers : [...browsers].reverse()
    for (const browser of order) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), `pola-bench-cold-${browser.id}-`))
      try {
        const sample = await measureLaunch(browser, server, {
          dir,
          phase: 'cold',
          index,
          closeTabAfter: false
        })
        cold[browser.id].push(sample)
        log(`  cold ${browser.name}: DCL ${sample.firstPageDclMs} ms, paint ${sample.firstPagePaintMs} ms`)
      } catch (error) {
        errors.push({ browser: browser.id, phase: 'cold', index, message: error.message })
        log(`  cold ${browser.name} errore: ${error.message}`)
      } finally {
        fs.rmSync(dir, { recursive: true, force: true })
      }
    }
  }

  log('suite launch: warm profile')
  const warmDirs = {}
  for (const browser of browsers) {
    warmDirs[browser.id] = fs.mkdtempSync(path.join(os.tmpdir(), `pola-bench-warm-${browser.id}-`))
  }
  try {
    for (const browser of browsers) {
      try {
        await measureLaunch(browser, server, {
          dir: warmDirs[browser.id],
          phase: 'warmup',
          index: 0,
          closeTabAfter: true
        })
      } catch (error) {
        errors.push({ browser: browser.id, phase: 'warmup', message: error.message })
      }
    }
    await sleep(400)
    for (let index = 0; index < iterations; index += 1) {
      const order = index % 2 === 0 ? [...browsers].reverse() : browsers
      for (const browser of order) {
        try {
          const sample = await measureLaunch(browser, server, {
            dir: warmDirs[browser.id],
            phase: 'warm',
            index,
            closeTabAfter: true
          })
          warm[browser.id].push(sample)
          log(`  warm ${browser.name}: DCL ${sample.firstPageDclMs} ms, paint ${sample.firstPagePaintMs} ms`)
        } catch (error) {
          errors.push({ browser: browser.id, phase: 'warm', index, message: error.message })
          log(`  warm ${browser.name} errore: ${error.message}`)
        }
        await sleep(200)
      }
    }
  } finally {
    for (const dir of Object.values(warmDirs)) {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  }

  return { cold, warm, errors }
}
