import { openSession } from '../lib/session.mjs'
import { sleep } from '../lib/stats.mjs'

async function waitForLoadEvent(cdp, action, timeoutMs) {
  let listener = null
  const promise = new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      if (listener) {
        cdp.off('Page.loadEventFired', listener)
      }
      reject(new Error('Page load timeout'))
    }, timeoutMs)
    listener = () => {
      clearTimeout(timer)
      resolve()
    }
    cdp.on('Page.loadEventFired', listener)
  })
  try {
    await action()
    await promise
  } finally {
    if (listener) {
      cdp.off('Page.loadEventFired', listener)
    }
  }
}

export async function navigateAndMeasure(session, url, options = {}) {
  const { cacheDisabled = true, timeoutMs = 25000 } = options
  const cdp = session.pageCdp
  await cdp.send('Network.setCacheDisabled', { cacheDisabled })
  if (cacheDisabled) {
    await cdp.send('Network.clearBrowserCache').catch(() => undefined)
  }
  await waitForLoadEvent(cdp, () => {
    return cdp.send('Page.navigate', { url: 'about:blank' })
  }, 5000).catch(() => undefined)
  await sleep(60)
  const wallStartedAt = performance.now()
  await waitForLoadEvent(cdp, () => {
    return cdp.send('Page.navigate', { url })
  }, timeoutMs)
  const wallMs = performance.now() - wallStartedAt
  await cdp.send('Runtime.evaluate', {
    expression: `new Promise((resolve) => {
      const hasFcp = () => performance.getEntriesByName('first-contentful-paint').length > 0
      if (hasFcp()) {
        resolve(true)
        return
      }
      const startedAt = performance.now()
      const step = () => {
        if (hasFcp() || performance.now() - startedAt > 350) {
          resolve(true)
          return
        }
        setTimeout(step, 16)
      }
      setTimeout(step, 16)
    })`,
    awaitPromise: true,
    returnByValue: true
  })
  const metrics = await cdp.send('Runtime.evaluate', {
    expression: `(() => {
      const nav = performance.getEntriesByType('navigation')[0];
      const paints = performance.getEntriesByType('paint');
      const fp = paints.find((entry) => entry.name === 'first-paint')?.startTime ?? null;
      const fcp = paints.find((entry) => entry.name === 'first-contentful-paint')?.startTime ?? null;
      const resources = performance.getEntriesByType('resource');
      const transfer = (nav?.transferSize || 0) + resources.reduce((sum, entry) => sum + (entry.transferSize || 0), 0);
      return {
        url: location.href,
        ttfbMs: nav ? +(nav.responseStart - nav.startTime).toFixed(2) : null,
        dclMs: nav ? +(nav.domContentLoadedEventEnd - nav.startTime).toFixed(2) : null,
        loadMs: nav ? +(nav.loadEventEnd - nav.startTime).toFixed(2) : null,
        fpMs: fp !== null ? +fp.toFixed(2) : null,
        fcpMs: fcp !== null ? +fcp.toFixed(2) : null,
        resourceCount: resources.length,
        transferKB: +(transfer / 1024).toFixed(1)
      };
    })()`,
    returnByValue: true
  })
  return { ...metrics.result.value, wallMs: Number(wallMs.toFixed(2)) }
}

async function preparePage(session) {
  await session.pageCdp.send('Page.enable')
  await session.pageCdp.send('Network.enable')
  await session.pageCdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 800,
    deviceScaleFactor: 2,
    mobile: false
  })
}

export async function runLocalSuite(context) {
  const { browsers, server, quick, log } = context
  const cases = [
    { id: 'L1_minimal', url: `${server.baseUrl}/l1` },
    { id: 'L2_heavy_dom', url: `${server.baseUrl}/l2` },
    { id: 'L3_heavy_js', url: `${server.baseUrl}/l3` },
    { id: 'L4_multi_resources', url: `${server.baseUrl}/l4` }
  ]
  const cachedCases = [
    { id: 'L2_heavy_dom_cached', url: `${server.baseUrl}/l2?cache=1` },
    { id: 'L4_multi_resources_cached', url: `${server.baseUrl}/l4?cache=1` }
  ]
  const runs = quick ? 2 : 5
  const cold = {}
  const cached = {}
  const errors = []
  for (const item of [...cases, ...cachedCases]) {
    cold[item.id] = {}
    if (!cached[item.id]) {
      cached[item.id] = {}
    }
  }
  for (const browser of browsers) {
    const initialUrl = `${server.baseUrl}/l1`
    log(`suite local: ${browser.name}`)
    let session = null
    try {
      session = await openSession(browser, {
        initialUrl,
        settleMs: quick ? 1500 : 5000
      })
      await preparePage(session)
      await navigateAndMeasure(session, `${server.baseUrl}/l2`, { cacheDisabled: true })
      for (const testCase of cases) {
        await navigateAndMeasure(session, testCase.url, { cacheDisabled: true })
        const samples = []
        for (let run = 0; run < runs; run += 1) {
          try {
            samples.push(await navigateAndMeasure(session, testCase.url, { cacheDisabled: true }))
          } catch (error) {
            errors.push({ browser: browser.id, case: testCase.id, run, message: error.message })
          }
        }
        cold[testCase.id][browser.id] = samples
        log(`  ${testCase.id}: ${samples.length} campioni`)
      }
      for (const testCase of cachedCases) {
        await navigateAndMeasure(session, testCase.url, { cacheDisabled: false })
        const samples = []
        for (let run = 0; run < runs; run += 1) {
          try {
            samples.push(await navigateAndMeasure(session, testCase.url, { cacheDisabled: false }))
          } catch (error) {
            errors.push({ browser: browser.id, case: testCase.id, run, message: error.message })
          }
        }
        cached[testCase.id][browser.id] = samples
        log(`  ${testCase.id}: ${samples.length} campioni`)
      }
    } catch (error) {
      errors.push({ browser: browser.id, phase: 'local', message: error.message })
      log(`  errore: ${error.message}`)
    } finally {
      if (session) {
        await session.stop()
      }
    }
  }
  return { cold, cached, errors }
}

export async function runRemoteSuite(context) {
  const { browsers, server, quick, log } = context
  const sites = [
    { id: 'example_com', url: 'https://example.com/' },
    { id: 'hacker_news', url: 'https://news.ycombinator.com/' },
    { id: 'wikipedia_browser', url: 'https://en.wikipedia.org/wiki/Web_browser' },
    { id: 'github_trending', url: 'https://github.com/trending' },
    { id: 'theverge', url: 'https://www.theverge.com/' }
  ]
  const runs = quick ? 1 : 3
  const result = {}
  const errors = []
  for (const site of sites) {
    result[site.id] = { url: site.url }
  }
  for (const browser of browsers) {
    log(`suite remote: ${browser.name}`)
    let session = null
    try {
      session = await openSession(browser, {
        initialUrl: `${server.baseUrl}/blank`,
        settleMs: quick ? 1500 : 5000
      })
      await preparePage(session)
      for (const site of sites) {
        const samples = []
        for (let run = 0; run < runs; run += 1) {
          try {
            samples.push(await navigateAndMeasure(session, site.url, { cacheDisabled: true, timeoutMs: 25000 }))
          } catch (error) {
            errors.push({ browser: browser.id, site: site.id, run, message: error.message })
          }
          await sleep(250)
        }
        result[site.id][browser.id] = samples
        log(`  ${site.id}: ${samples.length} campioni`)
      }
    } catch (error) {
      errors.push({ browser: browser.id, phase: 'remote', message: error.message })
      log(`  errore: ${error.message}`)
    } finally {
      if (session) {
        await session.stop()
      }
    }
  }
  return { sites: result, errors }
}
