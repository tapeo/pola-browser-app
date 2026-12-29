import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

import { sleep } from '../lib/stats.mjs'
import { readPlistVersion } from '../lib/process.mjs'

function seedProfile(dir) {
  fs.mkdirSync(dir, { recursive: true })
  const statePath = path.join(dir, 'state.json')
  if (fs.existsSync(statePath)) {
    return
  }
  fs.writeFileSync(
    statePath,
    JSON.stringify({
      version: 1,
      slices: {
        onboarding: {
          v: 1,
          data: { status: 'completed', updatedAt: Date.now() }
        }
      }
    })
  )
}

export const pola = {
  id: 'pola',
  name: 'Pola',
  locate() {
    return process.env.POLA_APP || '/Applications/Pola.app'
  },
  binary() {
    return path.join(this.locate(), 'Contents', 'MacOS', 'Pola')
  },
  version() {
    return readPlistVersion(this.locate()) || readPolaPackageVersion()
  },
  spawn({ dir, port, extraArgs = [] }) {
    seedProfile(dir)
    const extraFlags = (process.env.POLA_BENCH_EXTRA_FLAGS || '').split(' ').filter(Boolean)
    const args = [`--remote-debugging-port=${port}`, ...extraFlags, ...extraArgs]
    return spawn(this.binary(), args, {
      stdio: 'ignore',
      env: {
        ...process.env,
        POLA_USER_DATA: dir,
        POLA_BENCH: '1'
      }
    })
  },
  async openTab(session, url) {
    for (let attempt = 0; attempt < 150; attempt += 1) {
      const response = await session.sidebarCdp.send('Runtime.evaluate', {
        expression: `window.pola.invoke("tabs.create", { url: ${JSON.stringify(url)} })`,
        awaitPromise: true,
        returnByValue: true
      })
      const result = response.result?.value
      if (result && result.ok) {
        return result.result
      }
      await sleep(15)
    }
    throw new Error('Pola tabs.create failed after retries')
  },
  async activateTab(session, tabId) {
    await session.sidebarCdp.send('Runtime.evaluate', {
      expression: `window.pola.invoke("tabs.activate", { tabId: ${JSON.stringify(tabId)} })`,
      awaitPromise: true,
      returnByValue: true
    })
  },
  async unloadTab(session, tabId) {
    await session.sidebarCdp.send('Runtime.evaluate', {
      expression: `window.pola.invoke("tabs.unload", { tabId: ${JSON.stringify(tabId)} })`,
      awaitPromise: true,
      returnByValue: true
    })
  },
  async closeTab(session, tabId) {
    await session.sidebarCdp
      .send('Runtime.evaluate', {
        expression: `window.pola.invoke("tabs.close", { tabId: ${JSON.stringify(tabId)} })`,
        awaitPromise: true,
        returnByValue: true
      })
      .catch(() => undefined)
  }
}

function readPolaPackageVersion() {
  try {
    const packagePath = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..', 'package.json')
    return JSON.parse(fs.readFileSync(packagePath, 'utf8')).version ?? null
  } catch {
    return null
  }
}
