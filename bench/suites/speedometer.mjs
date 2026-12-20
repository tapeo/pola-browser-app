import { openSession } from '../lib/session.mjs'
import { sleep } from '../lib/stats.mjs'

const SPEEDOMETER_URL = 'https://browserbench.org/Speedometer3.1/'

async function runOne(session, runIndex) {
  const cdp = session.pageCdp
  if (runIndex > 0) {
    await cdp.send('Page.reload', { ignoreCache: false })
    await sleep(2500)
  }
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const ready = await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const button = document.querySelector('button.start-tests-button, #home button, button');
        return Boolean(button && button.textContent && button.textContent.toLowerCase().includes('start'));
      })()`,
      returnByValue: true
    })
    if (ready.result?.value === true) {
      break
    }
    await sleep(250)
  }
  const startedAt = performance.now()
  await cdp.send('Runtime.evaluate', {
    expression: `(() => {
      const button = [...document.querySelectorAll('button')].find((element) => element.textContent.toLowerCase().includes('start'));
      if (!button) throw new Error('No Start button found');
      button.click();
      return button.textContent.trim();
    })()`,
    returnByValue: true
  })
  for (let attempt = 0; attempt < 300; attempt += 1) {
    await sleep(500)
    const result = await cdp.send('Runtime.evaluate', {
      expression: `(() => {
        const summary = document.querySelector('#summary');
        const scoreElement = document.querySelector('#result-number, .score-number, #summary .score');
        const isDone = location.hash === '#summary' || (summary && getComputedStyle(summary).display !== 'none' && scoreElement && parseFloat(scoreElement.textContent) > 0);
        if (!isDone) return null;
        const score = scoreElement ? parseFloat(scoreElement.textContent.trim()) : 0;
        const marginElement = document.querySelector('#confidence-number, .score-margin');
        const subtests = {};
        if (window.benchmarkClient && window.benchmarkClient._measuredValuesList && window.benchmarkClient._measuredValuesList.length) {
          const last = window.benchmarkClient._measuredValuesList[window.benchmarkClient._measuredValuesList.length - 1];
          if (last && last.tests) {
            for (const [name, value] of Object.entries(last.tests)) {
              subtests[name] = +(value.total ?? value.mean ?? 0).toFixed(2);
            }
          }
        }
        return {
          score,
          margin: marginElement ? marginElement.textContent.trim() : null,
          subtests
        };
      })()`,
      returnByValue: true
    }).catch(() => null)
    const value = result?.result?.value
    if (value && Number.isFinite(value.score) && value.score > 0) {
      return {
        ...value,
        elapsedSec: Number(((performance.now() - startedAt) / 1000).toFixed(1))
      }
    }
  }
  throw new Error(`Speedometer timeout on ${session.browser.name} run ${runIndex}`)
}

export async function runSpeedometerSuite(context) {
  const { browsers, quick, log } = context
  const runs = quick ? 1 : 3
  const result = {}
  const errors = []
  for (const browser of browsers) {
    result[browser.id] = []
  }
  for (const browser of browsers) {
    log(`suite speedometer: ${browser.name}`)
    let session = null
    try {
      session = await openSession(browser, {
        initialUrl: SPEEDOMETER_URL,
        settleMs: quick ? 1500 : 4000
      })
      const cdp = session.pageCdp
      await cdp.send('Page.enable')
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width: 1280,
        height: 800,
        deviceScaleFactor: 2,
        mobile: false
      })
      for (let run = 0; run < runs; run += 1) {
        try {
          const sample = await runOne(session, run)
          result[browser.id].push(sample)
          log(`  run ${run + 1}: ${sample.score} (${sample.elapsedSec} s)`)
        } catch (error) {
          errors.push({ browser: browser.id, run, message: error.message })
          log(`  errore: ${error.message}`)
        }
        await sleep(500)
      }
    } catch (error) {
      errors.push({ browser: browser.id, phase: 'speedometer', message: error.message })
      log(`  errore: ${error.message}`)
    } finally {
      if (session) {
        await session.stop()
      }
    }
  }
  return { runs: result, errors }
}
