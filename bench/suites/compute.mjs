import { openSession } from '../lib/session.mjs'
import { sleep } from '../lib/stats.mjs'

export async function runComputeSuite(context) {
  const { browsers, server, quick, log } = context
  const runs = quick ? 2 : 5
  const result = {}
  const errors = []
  for (const browser of browsers) {
    result[browser.id] = []
  }
  for (const browser of browsers) {
    log(`suite compute: ${browser.name}`)
    let session = null
    try {
      session = await openSession(browser, {
        initialUrl: `${server.baseUrl}/compute`,
        settleMs: quick ? 800 : 2000
      })
      const cdp = session.pageCdp
      await cdp.send('Page.enable')
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 1280,
        height: 800,
        deviceScaleFactor: 2,
        mobile: false
      })
      await cdp.send('Runtime.evaluate', { expression: 'window.runJsCompute()', returnByValue: true })
      await cdp.send('Runtime.evaluate', { expression: 'window.runDomLayout()', returnByValue: true })
      for (let run = 0; run < runs; run += 1) {
        try {
          const js = (await cdp.send('Runtime.evaluate', {
            expression: 'window.runJsCompute()',
            returnByValue: true
          })).result.value
          const dom = (await cdp.send('Runtime.evaluate', {
            expression: 'window.runDomLayout()',
            returnByValue: true
          })).result.value
          const render = (await cdp.send('Runtime.evaluate', {
            expression: 'window.runCanvasCompositor()',
            awaitPromise: true,
            returnByValue: true
          })).result.value
          result[browser.id].push({ js, dom, render })
          log(`  run ${run + 1}: JS ${js.totalMs} ms, DOM ${dom.totalMs} ms, render ${render.fps} fps`)
        } catch (error) {
          errors.push({ browser: browser.id, run, message: error.message })
        }
        await sleep(80)
      }
    } catch (error) {
      errors.push({ browser: browser.id, phase: 'compute', message: error.message })
      log(`  errore: ${error.message}`)
    } finally {
      if (session) {
        await session.stop()
      }
    }
  }
  return { runs: result, errors }
}
