import { expect, test } from '@playwright/test'
import type { ElectronApplication } from '@playwright/test'
import { cleanupUserData, launchApp, waitFor } from '../harness/app'
import { click, expectNoPrompt, fillBoth, openPage, pause, pressEnter, type } from '../harness/passwords'
import { startServer } from '../harness/server'
import type { ViewState } from '../../src/shared/common/types'

type Login = (app: ElectronApplication, tabId: string, view: () => Promise<ViewState>) => Promise<void>

const CASES: { name: string; path: string; login: Login }[] = [
  {
    name: 'plain form, control case',
    path: '/login',
    login: async (app, tabId) => {
      await fillBoth(app, tabId, '#username', '#password')
      await click(app, tabId, '#submit')
    }
  },
  {
    name: 'form inside a shadow root',
    path: '/login-shadow-form',
    login: async (app, tabId) => {
      await fillBoth(app, tabId, '#username', '#password')
      await click(app, tabId, '#submit')
    }
  },
  {
    name: 'each field in its own shadow root',
    path: '/login-shadow-fields',
    login: async (app, tabId) => {
      await fillBoth(app, tabId, 'input[name="username"]', 'input[name="password"]')
      await click(app, tabId, '#submit')
    }
  },
  {
    name: 'button of type button',
    path: '/login-plain-button',
    login: async (app, tabId) => {
      await fillBoth(app, tabId, '#username', '#password')
      await click(app, tabId, '#submit')
    }
  },
  {
    name: 'two steps, click on a div button',
    path: '/login-steps',
    login: async (app, tabId) => {
      await type(app, tabId, '#username', 'alice')
      await click(app, tabId, '#next')
      await type(app, tabId, '#password', 'secret-1')
      await click(app, tabId, '#submit')
    }
  },
  {
    name: 'two steps, Enter on the password',
    path: '/login-steps',
    login: async (app, tabId) => {
      await type(app, tabId, '#username', 'alice')
      await click(app, tabId, '#next')
      await type(app, tabId, '#password', 'secret-1')
      await pressEnter(app, tabId)
    }
  },
  {
    name: 'sign-in that takes four seconds',
    path: '/login-slow',
    login: async (app, tabId) => {
      await fillBoth(app, tabId, '#username', '#password')
      await click(app, tabId, '#submit')
    }
  },
  {
    name: 'Enter inside a form in a shadow root',
    path: '/login-shadow-form',
    login: async (app, tabId) => {
      await fillBoth(app, tabId, '#username', '#password')
      await pressEnter(app, tabId)
    }
  },
  {
    name: 'showing the password before signing in',
    path: '/login-reveal',
    login: async (app, tabId, view) => {
      await fillBoth(app, tabId, '#username', '#password')
      await click(app, tabId, '#eye')
      await expectNoPrompt(view, 4000)
      await click(app, tabId, '#submit')
    }
  },
  {
    name: 'a form without a form element next to a search field',
    path: '/login-search',
    login: async (app, tabId) => {
      await fillBoth(app, tabId, '#username', '#password')
      await click(app, tabId, '#submit')
    }
  }
]

const SILENT_CASES: { name: string; path: string; wait: number; act: Login }[] = [
  {
    name: 'forgot password',
    path: '/login-forgot',
    wait: 5000,
    act: async (app, tabId) => {
      await fillBoth(app, tabId, '#username', '#password')
      await click(app, tabId, '#forgot')
    }
  },
  {
    name: 'a failed sign-in followed by a link',
    path: '/login-failed',
    wait: 5000,
    act: async (app, tabId) => {
      await fillBoth(app, tabId, '#username', '#password')
      await click(app, tabId, '#submit')
      await pause(500)
      await click(app, tabId, '#link')
    }
  },
  {
    name: 'a sign-in rejected after four seconds',
    path: '/login-rejected',
    wait: 8000,
    act: async (app, tabId) => {
      await fillBoth(app, tabId, '#username', '#password')
      await click(app, tabId, '#submit')
    }
  }
]

for (const item of SILENT_CASES) {
  test(`passwords: no save prompt after ${item.name}`, async () => {
    const server = await startServer()
    const launched = await launchApp()
    try {
      const { app, view } = launched
      const tabId = await openPage(launched, `${server.url}${item.path}`)
      await item.act(app, tabId, view)
      await expectNoPrompt(view, item.wait)
    } finally {
      await launched.app.close()
      await cleanupUserData(launched.userDataDir)
      await server.close()
    }
  })
}

for (const item of CASES) {
  test(`passwords: save prompt after ${item.name}`, async () => {
    const server = await startServer()
    const launched = await launchApp()
    try {
      const { view, app } = launched
      const tabId = await openPage(launched, `${server.url}${item.path}`)
      await item.login(app, tabId, view)
      await waitFor(async () => (await view()).tabs[tabId].record.url.includes('/welcome'), 9000)
      await waitFor(async () => (await view()).passwordsOverlay?.kind === 'prompt', 6000)
      const overlay = (await view()).passwordsOverlay
      expect(overlay?.kind === 'prompt' && overlay.prompt.username).toBe('alice')
    } finally {
      await launched.app.close()
      await cleanupUserData(launched.userDataDir)
      await server.close()
    }
  })
}
