import { spawn } from 'node:child_process'
import path from 'node:path'

import { readPlistVersion } from '../lib/process.mjs'

export const chrome = {
  id: 'chrome',
  name: 'Google Chrome',
  locate() {
    return process.env.CHROME_APP || '/Applications/Google Chrome.app'
  },
  binary() {
    return path.join(this.locate(), 'Contents', 'MacOS', 'Google Chrome')
  },
  version() {
    return readPlistVersion(this.locate())
  },
  spawn({ dir, port, openUrl, extraArgs = [] }) {
    const args = [
      `--user-data-dir=${dir}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-search-engine-choice-screen',
      '--disable-sync',
      `--remote-debugging-port=${port}`,
      '--window-size=1280,800',
      ...extraArgs
    ]
    if (openUrl) {
      args.push(openUrl)
    }
    return spawn(this.binary(), args, { stdio: 'ignore' })
  },
  async openTab(session, url) {
    const result = await session.browserCdp.send('Target.createTarget', { url })
    return result.targetId
  },
  async activateTab(session, tabId) {
    await session.browserCdp.send('Target.activateTarget', { targetId: tabId })
  },
  async closeTab(session, tabId) {
    await session.browserCdp.send('Target.closeTarget', { targetId: tabId }).catch(() => undefined)
  }
}
