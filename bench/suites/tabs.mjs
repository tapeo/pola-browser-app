import { connectCdp, listTargets } from '../lib/cdp.mjs'
import { openSession } from '../lib/session.mjs'
import { sleep } from '../lib/stats.mjs'

async function connectTabPage(session, token) {
  const targets = await listTargets(session.port)
  const target = targets.find((candidate) => {
    return candidate.type === 'page' && candidate.webSocketDebuggerUrl && candidate.url.includes(`id=${token}`)
  })
  if (!target) {
    throw new Error(`Tab target not found: ${token}`)
  }
  return connectCdp(target.webSocketDebuggerUrl)
}

async function runTabsSession(browser, server, sessionIndex, quick) {
  const initToken = `init_${browser.id}_${sessionIndex}`
  const initPaint = server.waitBeacon(`paint_${initToken}`)
  const session = await openSession(browser, {
    initialUrl: `${server.baseUrl}/ready.html?id=${initToken}`,
    settleMs: quick ? 200 : 400,
    connectInitialPage: false
  })
  const newTabSamples = []
  const switchSamples = []
  try {
    await initPaint
    for (let warmup = 0; warmup < 2; warmup += 1) {
      const token = `warmup_${browser.id}_${sessionIndex}_${warmup}`
      const paint = server.waitBeacon(`paint_${token}`)
      const tabId = await browser.openTab(session, `${server.baseUrl}/ready.html?id=${token}`)
      await paint
      await browser.closeTab(session, tabId)
    }
    const tabs = []
    for (let index = 0; index < 10; index += 1) {
      const token = `tab_${browser.id}_${sessionIndex}_${index}`
      const dcl = server.waitBeacon(`dcl_${token}`)
      const paint = server.waitBeacon(`paint_${token}`)
      const startedAt = performance.now()
      const tabId = await browser.openTab(session, `${server.baseUrl}/ready.html?id=${token}`)
      const dclTimestamp = await dcl
      const paintTimestamp = await paint
      newTabSamples.push({
        dclMs: Number((dclTimestamp - startedAt).toFixed(2)),
        paintMs: Number((paintTimestamp - startedAt).toFixed(2))
      })
      tabs.push({ id: tabId, token })
      if (tabs.length > 8) {
        const old = tabs.shift()
        await browser.closeTab(session, old.id)
      }
      await sleep(80)
    }
    const connections = []
    for (const tab of tabs) {
      connections.push({ id: tab.id, token: tab.token, cdp: await connectTabPage(session, tab.token) })
    }
    for (let step = 0; step < 20; step += 1) {
      const target = connections[step % connections.length]
      const startedAt = performance.now()
      await browser.activateTab(session, target.id)
      await target.cdp.send('Runtime.evaluate', {
        expression: 'new Promise(resolve => requestAnimationFrame(() => resolve(true)))',
        awaitPromise: true,
        returnByValue: true
      })
      switchSamples.push({ toRafMs: Number((performance.now() - startedAt).toFixed(2)) })
      await sleep(60)
    }
    for (const connection of connections) {
      connection.cdp.close()
    }
    const unloadedSamples = []
    if (typeof browser.unloadTab === 'function') {
      const token = `unloaded_${browser.id}_${sessionIndex}`
      const tabId = await browser.openTab(session, `${server.baseUrl}/ready.html?id=${token}&delay=120`)
      await server.waitBeacon(`paint_${token}`)
      for (let index = 0; index < 10; index += 1) {
        await browser.unloadTab(session, tabId)
        const paint = server.waitBeacon(`paint_${token}`)
        const startedAt = performance.now()
        await browser.activateTab(session, tabId)
        const paintTimestamp = await paint
        unloadedSamples.push({ paintMs: Number((paintTimestamp - startedAt).toFixed(2)) })
        await sleep(60)
      }
      await browser.closeTab(session, tabId)
    }
    return { newTabSamples, switchSamples, unloadedSamples }
  } finally {
    await session.stop()
  }
}

export async function runTabsSuite(context) {
  const { browsers, server, quick, log } = context
  const rounds = quick ? 1 : 2
  const newTab = {}
  const tabSwitch = {}
  const unloadedSwitch = {}
  const errors = []
  for (const browser of browsers) {
    newTab[browser.id] = []
    tabSwitch[browser.id] = []
    unloadedSwitch[browser.id] = []
  }
  for (let round = 0; round < rounds; round += 1) {
    const order = round % 2 === 0 ? browsers : [...browsers].reverse()
    for (const browser of order) {
      log(`suite tabs: ${browser.name}, round ${round + 1}`)
      try {
        const result = await runTabsSession(browser, server, round, quick)
        newTab[browser.id].push(...result.newTabSamples)
        tabSwitch[browser.id].push(...result.switchSamples)
        unloadedSwitch[browser.id].push(...result.unloadedSamples)
        log(`  nuova tab: ${result.newTabSamples.length} campioni, cambio tab: ${result.switchSamples.length} campioni, tab scaricata: ${result.unloadedSamples.length} campioni`)
      } catch (error) {
        errors.push({ browser: browser.id, phase: 'tabs', round, message: error.message })
        log(`  errore: ${error.message}`)
      }
      await sleep(300)
    }
  }
  return { newTab, tabSwitch, unloadedSwitch, errors }
}

