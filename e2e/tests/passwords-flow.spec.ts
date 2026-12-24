import { expect, test } from '@playwright/test'
import type { ElectronApplication } from '@playwright/test'
import { cleanupUserData, invokeFromPage, launchApp, waitFor } from '../harness/app'
import type { LaunchedApp } from '../harness/app'
import { click, expectNoPrompt, fillBoth, openPage, pause, pressEnter, type } from '../harness/passwords'
import { startServer } from '../harness/server'

interface Session extends LaunchedApp {
  url: string
  tabId: string
}

async function withPage(path: string, run: (session: Session) => Promise<void>): Promise<void> {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const tabId = await openPage(launched, `${server.url}${path}`)
    await run({ ...launched, url: server.url, tabId })
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
}

async function contentsUrl(app: ElectronApplication, tabId: string): Promise<string> {
  return app.evaluate((_electron, id) => {
    const hook = (globalThis as Record<string, unknown>).__polaE2E as {
      getTabManager: () => { getWebContents: (tab: string) => Electron.WebContents | null }
    }
    return hook.getTabManager().getWebContents(id)?.getURL() ?? ''
  }, tabId)
}

async function reach(session: Session, part: string): Promise<void> {
  await waitFor(async () => (await contentsUrl(session.app, session.tabId)).includes(part), 9000)
}

async function promptedUsername(session: Session): Promise<string> {
  await waitFor(async () => (await session.view()).passwordsOverlay?.kind === 'prompt', 8000)
  const overlay = (await session.view()).passwordsOverlay
  if (overlay?.kind !== 'prompt') {
    return ''
  }
  return overlay.prompt.username
}

async function savePrompt(session: Session): Promise<void> {
  await pause(600)
  await invokeFromPage(session.page, 'passwords.promptSave', { username: 'alice' })
  await waitFor(async () => (await session.view()).passwordsOverlay === null)
  const listed = (await invokeFromPage(session.page, 'passwords.list')) as {
    result: { entries: { username: string }[] }
  }
  expect(listed.result.entries.map((entry) => entry.username)).toEqual(['alice'])
}

async function signIn(session: Session): Promise<void> {
  await fillBoth(session.app, session.tabId, '#username', '#password')
  await click(session.app, session.tabId, '#submit')
}

for (const path of ['/login-release', '/login-release-spa']) {
  test(`passwords flow: a button that signs in on release, ${path.slice(1)}`, async () => {
    await withPage(path, async (session) => {
      await fillBoth(session.app, session.tabId, '#username', '#password')
      await click(session.app, session.tabId, '#submit p')
      expect(await promptedUsername(session)).toBe('alice')
    })
  })
}

test('passwords flow: Enter on a page that disables the field at once', async () => {
  await withPage('/login-enter-disables', async (session) => {
    await fillBoth(session.app, session.tabId, '#username', '#password')
    await pressEnter(session.app, session.tabId)
    expect(await promptedUsername(session)).toBe('alice')
  })
})

test('passwords flow: username and password on two pages', async () => {
  await withPage('/two-step', async (session) => {
    await type(session.app, session.tabId, '#step-username', 'alice')
    await click(session.app, session.tabId, '#step-submit')
    await reach(session, '/two-step-password')
    await pause(500)
    await type(session.app, session.tabId, '#step-password', 'secret-1')
    await click(session.app, session.tabId, '#step-two-submit')
    expect(await promptedUsername(session)).toBe('alice')
  })
})

test('passwords flow: the prompt stays through redirects', async () => {
  await withPage('/login-redirects', async (session) => {
    await signIn(session)
    await reach(session, '/landing-done')
    await pause(1500)
    expect(await promptedUsername(session)).toBe('alice')
    await savePrompt(session)
  })
})

for (const path of ['/login-drm', '/login-drm-late']) {
  test(`passwords flow: the prompt survives the DRM warning, ${path.slice(1)}`, async () => {
    await withPage(path, async (session) => {
      await signIn(session)
      await reach(session, 'pola-drm://')
      await pause(1500)
      expect(await promptedUsername(session)).toBe('alice')
      await savePrompt(session)
    })
  })
}

test('passwords flow: the prompt stays with its tab', async () => {
  await withPage('/login', async (session) => {
    await signIn(session)
    expect(await promptedUsername(session)).toBe('alice')
    await invokeFromPage(session.page, 'tabs.create', { url: `${session.url}/page1` })
    await waitFor(async () => (await session.view()).activeTabId !== session.tabId)
    await waitFor(async () => (await session.view()).passwordsOverlay === null)
    await invokeFromPage(session.page, 'tabs.activate', { tabId: session.tabId })
    expect(await promptedUsername(session)).toBe('alice')
    await savePrompt(session)
  })
})

const SILENT_CASES: { name: string; path: string; wait: number; act: (session: Session) => Promise<void> }[] = [
  {
    name: 'closing a filled sign-in window',
    path: '/login-modal',
    wait: 6000,
    act: async (session) => {
      await fillBoth(session.app, session.tabId, '#username', '#password')
      await click(session.app, session.tabId, '#close')
    }
  },
  {
    name: 'a field disabled while the site refuses the password',
    path: '/login-disabled-error',
    wait: 8000,
    act: signIn
  },
  {
    name: 'a refused sign-in reloaded on another path',
    path: '/login-error-path',
    wait: 5000,
    act: signIn
  }
]

for (const item of SILENT_CASES) {
  test(`passwords flow: no save prompt after ${item.name}`, async () => {
    await withPage(item.path, async (session) => {
      await item.act(session)
      await expectNoPrompt(session.view, item.wait)
    })
  })
}
