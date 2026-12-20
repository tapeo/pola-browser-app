import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { ardia } from './browsers/ardia.mjs'
import { chrome } from './browsers/chrome.mjs'
import { pola } from './browsers/pola.mjs'
import { checkPreflight } from './lib/preflight.mjs'
import { gitInfo, machineInfo } from './lib/process.mjs'
import { startBenchServer } from './pages/server.mjs'
import { writeReport } from './report.mjs'
import { runComputeSuite } from './suites/compute.mjs'
import { runLaunchSuite } from './suites/launch.mjs'
import { runMemorySuite } from './suites/memory.mjs'
import { runLocalSuite, runRemoteSuite } from './suites/navigation.mjs'
import { runSpeedometerSuite } from './suites/speedometer.mjs'
import { runTabsSuite } from './suites/tabs.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const BROWSER_REGISTRY = { pola, ardia, chrome }
const SUITE_REGISTRY = {
  launch: runLaunchSuite,
  tabs: runTabsSuite,
  local: runLocalSuite,
  remote: runRemoteSuite,
  compute: runComputeSuite,
  memory: runMemorySuite,
  speedometer: runSpeedometerSuite
}
const DEFAULT_SUITES = ['launch', 'tabs', 'local', 'compute', 'memory', 'speedometer']
const QUICK_SUITES = ['launch', 'tabs', 'local', 'compute', 'memory']

function parseArgs(argv) {
  const options = {
    quick: false,
    strict: false,
    suites: null,
    browsers: null,
    out: null,
    help: false,
    rawArgs: [...argv]
  }
  const args = [...argv]
  while (args.length > 0) {
    const arg = args.shift()
    if (arg === '--') {
      continue
    } else if (arg === '--quick') {
      options.quick = true
    } else if (arg === '--strict') {
      options.strict = true
    } else if (arg === '--help' || arg === '-h') {
      options.help = true
    } else if (arg === '--suites' || arg === '--browsers' || arg === '--out') {
      const value = args.shift()
      if (!value) {
        throw new Error(`Missing value for ${arg}`)
      }
      if (arg === '--suites') {
        options.suites = value.split(',').map((item) => item.trim()).filter(Boolean)
      } else if (arg === '--browsers') {
        options.browsers = value.split(',').map((item) => item.trim()).filter(Boolean)
      } else {
        options.out = path.resolve(value)
      }
    } else if (arg.startsWith('--suites=')) {
      options.suites = arg.slice('--suites='.length).split(',').map((item) => item.trim()).filter(Boolean)
    } else if (arg.startsWith('--browsers=')) {
      options.browsers = arg.slice('--browsers='.length).split(',').map((item) => item.trim()).filter(Boolean)
    } else if (arg.startsWith('--out=')) {
      options.out = path.resolve(arg.slice('--out='.length))
    } else {
      throw new Error(`Unknown option: ${arg}`)
    }
  }
  return options
}

function usage() {
  console.log(`Usage: pnpm bench [-- --quick] [--suites launch,tabs,local,compute,memory,speedometer,remote]
                   [--browsers pola,ardia,chrome] [--out directory] [--strict]

Environment:
  POLA_APP    Pola app bundle (default /Applications/Pola.app)
  ARDIA_APP   Ardia app bundle (default /Applications/Ardia.app)
  CHROME_APP  Chrome app bundle (default /Applications/Google Chrome.app)

Outputs:
  <out>/results.json   raw samples and environment metadata
  <out>/report.html    standalone HTML report with table and notes

Regenerate the report from an existing run:
  pnpm bench:report <results.json | results-directory> [--out report.html]`)
}

function resolveBrowsers(requested) {
  if (requested) {
    const unknown = requested.filter((id) => {
      return !BROWSER_REGISTRY[id]
    })
    if (unknown.length > 0) {
      throw new Error(`Unknown browser: ${unknown.join(', ')}`)
    }
    const missing = requested.filter((id) => {
      return !fs.existsSync(BROWSER_REGISTRY[id].binary())
    })
    if (missing.length > 0) {
      throw new Error(`Browser bundle not found: ${missing.join(', ')}`)
    }
    return requested.map((id) => BROWSER_REGISTRY[id])
  }
  const available = []
  for (const id of ['pola', 'ardia', 'chrome']) {
    const browser = BROWSER_REGISTRY[id]
    if (fs.existsSync(browser.binary())) {
      available.push(browser)
    }
  }
  return available
}

function resolveSuites(requested, quick) {
  const suites = requested || (quick ? QUICK_SUITES : DEFAULT_SUITES)
  const unknown = suites.filter((id) => {
    return !SUITE_REGISTRY[id]
  })
  if (unknown.length > 0) {
    throw new Error(`Unknown suite: ${unknown.join(', ')}`)
  }
  return suites
}

function timestampFolder() {
  const now = new Date()
  const pad = (value) => {
    return String(value).padStart(2, '0')
  }
  const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
  const time = `${pad(now.getHours())}-${pad(now.getMinutes())}`
  const host = os.hostname().split('.')[0].replace(/[^a-zA-Z0-9_-]/g, '')
  return `${date}_${time}-${host}`
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  if (options.help) {
    usage()
    return
  }
  if (process.platform !== 'darwin') {
    throw new Error('The benchmark suite currently runs on macOS only.')
  }
  const preflight = checkPreflight({ strict: options.strict })
  for (const warning of preflight.warnings) {
    console.warn(`[bench] warning: ${warning}`)
  }
  if (preflight.fatal.length > 0) {
    for (const message of preflight.fatal) {
      console.error(`[bench] error: ${message}`)
    }
    process.exitCode = 1
    return
  }
  const browsers = resolveBrowsers(options.browsers)
  if (browsers.length < 2) {
    throw new Error('At least two browsers are required for a comparison.')
  }
  const suites = resolveSuites(options.suites, options.quick)
  const outputDir = options.out || path.join(ROOT, 'bench-results', timestampFolder())
  fs.mkdirSync(outputDir, { recursive: true })
  const resultsPath = path.join(outputDir, 'results.json')
  const reportPath = path.join(outputDir, 'report.html')
  const startedAt = new Date()
  const startedTime = Date.now()
  const browserMeta = {}
  for (const browser of browsers) {
    browserMeta[browser.id] = {
      id: browser.id,
      name: browser.name,
      version: browser.version(),
      path: browser.locate()
    }
  }
  const commandArgs = options.rawArgs.length > 0 ? ` -- ${options.rawArgs.join(' ')}` : ''
  const results = {
    meta: {
      schema: 1,
      startedAt: startedAt.toISOString(),
      durationMs: 0,
      quick: options.quick,
      suites,
      selectedBrowsers: browsers.map((browser) => browser.id),
      browsers: browserMeta,
      machine: machineInfo(),
      commit: gitInfo(ROOT),
      preflight,
      command: `pnpm bench${commandArgs}`,
      errors: []
    },
    suites: {}
  }
  const log = (message) => {
    console.log(`[bench] ${message}`)
  }
  const save = () => {
    results.meta.durationMs = Date.now() - startedTime
    fs.writeFileSync(resultsPath, JSON.stringify(results, null, 2))
  }
  const server = await startBenchServer()
  log(`output: ${outputDir}`)
  log(`browsers: ${browsers.map((browser) => `${browser.name} ${browserMeta[browser.id].version || ''}`).join(', ')}`)
  log(`suites: ${suites.join(', ')}${options.quick ? ' (quick)' : ''}`)
  try {
    for (const suiteId of suites) {
      const currentCheck = checkPreflight({ strict: false })
      const lockedMessage = currentCheck.fatal.find((message) => {
        return message.includes('screen is locked')
      })
      if (lockedMessage) {
        results.meta.errors.push({ suite: suiteId, message: lockedMessage })
        log(`suite ${suiteId} skipped: ${lockedMessage}`)
        break
      }
      log(`running ${suiteId}`)
      const startedSuite = Date.now()
      try {
        results.suites[suiteId] = await SUITE_REGISTRY[suiteId]({
          browsers,
          server,
          quick: options.quick,
          log
        })
      } catch (error) {
        results.suites[suiteId] = { error: error.message }
        results.meta.errors.push({ suite: suiteId, message: error.message })
        log(`suite ${suiteId} failed: ${error.message}`)
      }
      results.suites[suiteId].durationMs = Date.now() - startedSuite
      save()
    }
  } finally {
    await server.close()
  }
  results.meta.durationMs = Date.now() - startedTime
  results.meta.finishedAt = new Date().toISOString()
  save()
  writeReport(results, reportPath)
  log(`report: ${reportPath}`)
  log(`results: ${resultsPath}`)
  if (results.meta.errors.length > 0) {
    process.exitCode = 1
  }
}

main().catch((error) => {
  console.error(`[bench] ${error.message}`)
  process.exitCode = 1
})
