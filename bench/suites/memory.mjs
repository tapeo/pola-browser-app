import { openSession } from '../lib/session.mjs'
import { sampleProcessTree } from '../lib/process.mjs'
import { sleep } from '../lib/stats.mjs'

async function measureMemoryBrowser(browser, server, round, quick) {
  const settle = quick ? 1000 : 3000
  const session = await openSession(browser, {
    initialUrl: `${server.baseUrl}/memory/1`,
    settleMs: settle,
    connectInitialPage: true
  })
  try {
    await sleep(settle)
    const oneHeavyTab = sampleProcessTree(session.proc.pid, session.dir)
    const handles = []
    for (let index = 2; index <= 10; index += 1) {
      const tabId = await browser.openTab(session, `${server.baseUrl}/memory/${index}`)
      handles.push(tabId)
      await sleep(quick ? 150 : 400)
    }
    await sleep(quick ? 1500 : 5000)
    const tenHeavyTabs = sampleProcessTree(session.proc.pid, session.dir)
    for (const tabId of handles) {
      await browser.closeTab(session, tabId)
    }
    await sleep(quick ? 1500 : 4000)
    const afterClosingNine = sampleProcessTree(session.proc.pid, session.dir)
    return {
      round,
      oneHeavyTab,
      tenHeavyTabs,
      afterClosingNine
    }
  } finally {
    await session.stop()
  }
}

export async function runMemorySuite(context) {
  const { browsers, server, quick, log } = context
  const rounds = quick ? 1 : 2
  const result = {}
  const errors = []
  for (const browser of browsers) {
    result[browser.id] = []
  }
  for (let round = 0; round < rounds; round += 1) {
    const order = round % 2 === 0 ? browsers : [...browsers].reverse()
    for (const browser of order) {
      log(`suite memory: ${browser.name}, round ${round + 1}`)
      try {
        const samples = await measureMemoryBrowser(browser, server, round, quick)
        result[browser.id].push(samples)
        log(
          `  1 tab ${samples.oneHeavyTab.physFootprintMB} MB, 10 tab ${samples.tenHeavyTabs.physFootprintMB} MB, dopo chiusura ${samples.afterClosingNine.physFootprintMB} MB`
        )
      } catch (error) {
        errors.push({ browser: browser.id, round, message: error.message })
        log(`  errore: ${error.message}`)
      }
      await sleep(500)
    }
  }
  return { rounds: result, errors }
}
