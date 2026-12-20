import { spawn } from 'node:child_process'
import path from 'node:path'

import { readPlistVersion } from '../lib/process.mjs'

export const ardia = {
  id: 'ardia',
  name: 'Ardia',
  locate() {
    return process.env.ARDIA_APP || '/Applications/Ardia.app'
  },
  binary() {
    return path.join(this.locate(), 'Contents', 'MacOS', 'Ardia')
  },
  version() {
    return readPlistVersion(this.locate())
  },
  spawn({ dir, port, openUrl, extraArgs = [] }) {
    const args = [
      '--data-dir',
      dir,
      '--no-onboarding',
      '--no-ipc',
      '--remote-debugging-port',
      String(port),
      ...extraArgs
    ]
    if (openUrl) {
      args.push('--open-url', openUrl)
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
