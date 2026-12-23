import { test, expect } from '@playwright/test'
import type { ViewState } from '../../src/shared/common/types'
import {
  cleanupUserData,
  clickInTab,
  execInNewTab,
  execInTab,
  invokeFromPage,
  launchApp,
  submitNewTabPanel,
  waitFor,
  waitForWindow,
  type LaunchedApp
} from '../harness/app'
import { startServer, type TestServer } from '../harness/server'

interface Setup {
  launched: LaunchedApp
  home: TestServer
  assigned: TestServer
  login: TestServer
  personal: string
  work: string
}

async function setup(): Promise<Setup> {
  const home = await startServer()
  const assigned = await startServer()
  const login = await startServer()
  const launched = await launchApp()
  const { page, view } = launched
  await invokeFromPage(page, 'profiles.create', { name: 'Work' })
  await waitFor(async () => (await view()).profiles.length === 2)
  const [personal, work] = (await view()).profiles.map((profile) => profile.id)
  await invokeFromPage(page, 'profiles.setSiteProfile', { host: new URL(assigned.url).host, profileId: work })
  return { launched, home, assigned, login, personal, work }
}

async function teardown({ launched, home, assigned, login }: Setup): Promise<void> {
  await launched.app.close()
  await cleanupUserData(launched.userDataDir)
  await home.close()
  await assigned.close()
  await login.close()
}

function tabIds(state: ViewState): string[] {
  return Object.keys(state.tabs)
}

async function waitForTab(launched: LaunchedApp, tabId: string, url: string, profileId: string): Promise<void> {
  await waitFor(async () => {
    const tab = (await launched.view()).tabs[tabId]
    return Boolean(tab && tab.record.url === url && tab.record.profileId === profileId && !tab.runtime.loading && tab.runtime.loaded)
  })
}

async function openTab(launched: LaunchedApp, args: Record<string, unknown>): Promise<string> {
  const created = await invokeFromPage(launched.page, 'tabs.create', args)
  const tabId = (created as { result: string }).result
  await waitFor(async () => {
    const tab = (await launched.view()).tabs[tabId]
    return Boolean(tab && tab.runtime.loaded && !tab.runtime.loading)
  })
  return tabId
}

async function waitForNewTab(launched: LaunchedApp, known: string[]): Promise<string> {
  await waitFor(async () => tabIds(await launched.view()).length === known.length + 1)
  return tabIds(await launched.view()).find((id) => !known.includes(id)) as string
}

function browserWindowCount(launched: LaunchedApp): Promise<number> {
  return launched.app.evaluate((electronModule) => electronModule.BrowserWindow.getAllWindows().length)
}

async function windowViews(launched: LaunchedApp): Promise<{ id: number; view: ViewState }[]> {
  return (await launched.app.evaluate(() => {
    const hook = (globalThis as Record<string, unknown>).__polaE2E as {
      getWindows: () => Electron.BrowserWindow[]
      getViewForWindow: (windowId: number) => ViewState
    }
    return hook.getWindows().map((window) => ({ id: window.id, view: hook.getViewForWindow(window.id) }))
  })) as { id: number; view: ViewState }[]
}

async function execInWindow(launched: LaunchedApp, windowId: number, code: string): Promise<void> {
  await launched.app.evaluate(
    async (_electron, payload: { windowId: number; code: string }) => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as {
        getViewForWindow: (windowId: number) => ViewState
        getTabManagerForWindow: (windowId: number) => { getWebContents: (tabId: string) => Electron.WebContents | null }
      }
      const tabId = hook.getViewForWindow(payload.windowId).activeTabId as string
      await hook.getTabManagerForWindow(payload.windowId).getWebContents(tabId)?.executeJavaScript(payload.code)
    },
    { windowId, code }
  )
}

test('site profiles: opened by Pola, by a link and by a redirect', async () => {
  const context = await setup()
  const { launched, home, assigned, personal, work } = context
  const { app, page, view } = launched
  try {
    const typed = await openTab(launched, { url: `${assigned.url}/page1?setcookie=work`, profileId: personal })
    expect((await view()).tabs[typed].record.profileId).toBe(work)

    const source = await openTab(launched, { url: `${home.url}/page1` })
    expect((await view()).tabs[source].record.profileId).toBe(personal)
    let known = tabIds(await view())
    await execInTab(app, source, `location.href = '${assigned.url}/page2'`)
    const linked = await waitForNewTab(launched, known)
    await waitForTab(launched, linked, `${assigned.url}/page2`, work)
    expect((await view()).activeTabId).toBe(linked)
    expect((await view()).tabs[source].record.url).toBe(`${home.url}/page1`)
    expect(await execInTab(app, linked, 'document.cookie')).toBe('profile=work')
    expect(await execInTab(app, source, 'document.cookie')).toBe('')

    await invokeFromPage(page, 'tabs.activate', { tabId: source })
    known = tabIds(await view())
    await execInTab(app, source, `location.href = '${assigned.url}/page2'`)
    await waitFor(async () => (await view()).activeTabId === linked)
    expect(tabIds(await view())).toHaveLength(known.length)

    await invokeFromPage(page, 'tabs.activate', { tabId: source })
    await execInTab(app, source, `location.href = '/redirect?to=' + encodeURIComponent('${assigned.url}/page2?again')`)
    const redirected = await waitForNewTab(launched, known)
    await waitForTab(launched, redirected, `${assigned.url}/page2?again`, work)
    expect((await view()).tabs[source].record.url).toBe(`${home.url}/page1`)

    known = tabIds(await view())
    const empty = await openTab(launched, { url: `${home.url}/redirect?to=${encodeURIComponent(`${assigned.url}/page1`)}` })
    await waitForTab(launched, empty, `${assigned.url}/page1`, work)
    expect(tabIds(await view())).toHaveLength(known.length + 1)

    await invokeFromPage(page, 'tabs.activate', { tabId: source })
    known = tabIds(await view())
    await invokeFromPage(page, 'navigation.navigate', { url: `${assigned.url}/page1` })
    const addressed = await waitForNewTab(launched, known)
    await waitForTab(launched, addressed, `${assigned.url}/page1`, work)
    expect((await view()).tabs[source].record.url).toBe(`${home.url}/page1`)
  } finally {
    await teardown(context)
  }
})

test('site profiles: preview, background tab, popup window and private tab', async () => {
  const context = await setup()
  const { launched, home, assigned, personal, work } = context
  const { app, page, view } = launched
  try {
    const source = await openTab(launched, { url: `${home.url}/page1` })
    await execInTab(app, source, `window.open('${assigned.url}/page2'); 1`, true)
    await waitFor(async () => (await view()).linkPreview.previewTabId !== null)
    const previewId = (await view()).linkPreview.previewTabId as string
    await waitForTab(launched, previewId, `${assigned.url}/page2`, work)
    await invokeFromPage(page, 'linkPreview.close')
    await waitFor(async () => (await view()).linkPreview.previewTabId === null)

    const known = tabIds(await view())
    await execInTab(app, source, `document.getElementById('popup').href = '${assigned.url}/page1'; 1`)
    await clickInTab(app, source, '#popup', 4)
    const background = await waitForNewTab(launched, known)
    await waitForTab(launched, background, `${assigned.url}/page1`, work)
    expect((await view()).activeTabId).toBe(source)

    const windowCount = await browserWindowCount(launched)
    const tabCount = tabIds(await view()).length
    await execInTab(app, source, `window.open('${assigned.url}/page2', '', 'width=400,height=300'); 1`, true)
    await waitFor(async () => (await browserWindowCount(launched)) === windowCount + 1)
    expect(tabIds(await view())).toHaveLength(tabCount)

    const privateTab = await openTab(launched, { url: `${assigned.url}/page1`, profileId: 'private' })
    expect((await view()).tabs[privateTab].record.profileId).toBe('private')
    expect((await view()).tabs[source].record.profileId).toBe(personal)
  } finally {
    await teardown(context)
  }
})

test('site profiles: a manual choice stays and two rules do not loop', async () => {
  const context = await setup()
  const { launched, home, assigned, login, personal, work } = context
  const { app, page, view } = launched
  try {
    const manual = await openTab(launched, { url: `${assigned.url}/page1`, profileId: personal, keepProfile: true })
    await waitForTab(launched, manual, `${assigned.url}/page1`, personal)
    await execInTab(app, manual, `location.href = '${login.url}/redirect?to=' + encodeURIComponent('${assigned.url}/page2')`)
    await waitForTab(launched, manual, `${assigned.url}/page2`, personal)
    expect(tabIds(await view())).toHaveLength(1)

    await invokeFromPage(page, 'profiles.setSiteProfile', { host: new URL(home.url).host, profileId: personal })
    const query = new URLSearchParams({ other: assigned.url, left: '6' })
    await openTab(launched, { url: `${home.url}/pingpong?${query}` })
    await waitFor(async () => tabIds(await view()).length === 4)
    await new Promise((resolve) => setTimeout(resolve, 2000))
    expect(tabIds(await view())).toHaveLength(4)

    await invokeFromPage(page, 'tabs.openSiteInProfile', { tabId: manual, profileId: work })
    await waitForTab(launched, manual, `${assigned.url}/page2`, work)
    expect((await view()).siteProfiles[new URL(assigned.url).host]).toBe(work)
  } finally {
    await teardown(context)
  }
})

test('site profiles: the rules survive a restart and go with their profile', async () => {
  const context = await setup()
  const { launched, assigned, work } = context
  const host = new URL(assigned.url).host
  let restarted: LaunchedApp | null = null
  try {
    await launched.app.close()
    restarted = await launchApp({ userDataDir: launched.userDataDir })
    expect((await restarted.view()).siteProfiles[host]).toBe(work)
    await invokeFromPage(restarted.page, 'profiles.delete', { profileId: work })
    await waitFor(async () => Object.keys((await (restarted as LaunchedApp).view()).siteProfiles).length === 0)
  } finally {
    await restarted?.app.close()
    await teardown(context)
  }
})

test('site profiles: blank popups, the new tab panel, a second window and Settings', async () => {
  const context = await setup()
  const { launched, home, assigned, personal, work } = context
  const { app, page, view } = launched
  const host = new URL(assigned.url).host
  try {
    const source = await openTab(launched, { url: `${home.url}/page1` })
    let known = tabIds(await view())
    await execInTab(app, source, 'window.opened = window.open(""); 1', true)
    const blank = await waitForNewTab(launched, known)
    await execInTab(app, source, `window.opened.location.href = '${assigned.url}/page2'; 1`)
    await waitForTab(launched, blank, `${assigned.url}/page2`, work)
    expect(tabIds(await view())).toHaveLength(known.length + 1)

    await invokeFromPage(page, 'tabs.new')
    await waitFor(async () => (await view()).newTab.open)
    await waitFor(async () => (await execInNewTab(app, "document.activeElement?.className")) === 'new-tab-input')
    await execInNewTab(
      app,
      `(() => {
        const input = document.querySelector('.new-tab-input')
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
        setter.call(input, ${JSON.stringify(`${assigned.url}/page1`)})
        input.dispatchEvent(new Event('input', { bubbles: true }))
        return true
      })()`
    )
    await expect
      .poll(() =>
        execInNewTab(app, "[document.querySelector('.new-tab-input').value, document.querySelector('.new-tab-profile-name').textContent]")
      )
      .toEqual([`${assigned.url}/page1`, 'Work'])
    known = tabIds(await view())
    await submitNewTabPanel(app, `${assigned.url}/page1`)
    const submitted = await waitForNewTab(launched, known)
    await waitForTab(launched, submitted, `${assigned.url}/page1`, work)

    await invokeFromPage(page, 'shell.openSettings')
    const settings = await waitForWindow(app, '/settings/index.html')
    await settings.getByRole('button', { name: 'Profiles' }).click()
    await expect(settings.getByRole('heading', { name: 'Assigned sites' })).toBeVisible()
    await settings.getByLabel(`Profile for ${host}`).selectOption(personal)
    await waitFor(async () => (await view()).siteProfiles[host] === personal)
    await settings.getByRole('button', { name: 'Remove' }).click()
    await waitFor(async () => (await view()).siteProfiles[host] === undefined)
    await invokeFromPage(page, 'profiles.setSiteProfile', { host, profileId: work })

    await invokeFromPage(page, 'tabs.activate', { tabId: source })
    await waitFor(async () => (await view()).activeTabId === source)
    await invokeFromPage(page, 'window.new')
    await waitFor(async () => (await windowViews(launched)).length === 2)
    const secondWindow = async (): Promise<{ id: number; view: ViewState }> => (await windowViews(launched))[1]
    await waitFor(async () => {
      const { view: state } = await secondWindow()
      const tab = state.tabs[state.activeTabId as string]
      return tab.record.url === `${home.url}/page1` && tab.record.profileId === personal && tab.runtime.loaded && !tab.runtime.loading
    })
    const second = await secondWindow()
    const before = Object.keys(second.view.tabs)
    await execInWindow(launched, second.id, `location.href = '${assigned.url}/page2'`)
    await waitFor(async () => {
      const { view: state } = await secondWindow()
      const tab = state.tabs[state.activeTabId as string]
      return Object.keys(state.tabs).length === before.length + 1 && tab.record.url === `${assigned.url}/page2` && tab.record.profileId === work
    })
  } finally {
    await teardown(context)
  }
})

test('site profiles: tabs already open keep their profile and hand it to what they open', async () => {
  const context = await setup()
  const { launched, home, assigned, login, personal } = context
  const { app, page, view } = launched
  const host = new URL(assigned.url).host
  try {
    await invokeFromPage(page, 'profiles.removeSiteProfile', { host })
    const already = await openTab(launched, { url: `${assigned.url}/page1` })
    await invokeFromPage(page, 'profiles.setSiteProfile', { host, profileId: context.work })
    await execInTab(app, already, `location.href = '${login.url}/page1'`)
    await waitForTab(launched, already, `${login.url}/page1`, personal)
    await execInTab(app, already, `location.href = '${assigned.url}/page2'`)
    await waitForTab(launched, already, `${assigned.url}/page2`, personal)
    expect(tabIds(await view())).toHaveLength(1)

    let known = tabIds(await view())
    await execInTab(app, already, 'window.opened = window.open(""); 1', true)
    const blank = await waitForNewTab(launched, known)
    await execInTab(app, already, `window.opened.location.href = '${assigned.url}/page1'; 1`)
    await waitForTab(launched, blank, `${assigned.url}/page1`, personal)

    await invokeFromPage(page, 'tabs.activate', { tabId: already })
    known = tabIds(await view())
    const back = `${login.url}/redirect?to=${encodeURIComponent(`${assigned.url}/page2`)}`
    await execInTab(app, already, `window.open('${back}'); 1`, true)
    await waitFor(async () => (await view()).linkPreview.previewTabId !== null)
    await waitForTab(launched, (await view()).linkPreview.previewTabId as string, `${assigned.url}/page2`, personal)
  } finally {
    await teardown(context)
  }
})

test('site profiles: a page that keeps retrying opens one tab', async () => {
  const context = await setup()
  const { launched, home, assigned, work } = context
  const { app, view } = launched
  try {
    const source = await openTab(launched, { url: `${home.url}/page1` })
    const known = tabIds(await view())
    await execInTab(app, source, `window.retry = setInterval(() => { location.href = '${assigned.url}/page2' }, 300); 1`)
    const routed = await waitForNewTab(launched, known)
    await waitForTab(launched, routed, `${assigned.url}/page2`, work)
    await new Promise((resolve) => setTimeout(resolve, 3000))
    expect(tabIds(await view())).toHaveLength(known.length + 1)
    expect((await view()).tabs[source].record.url).toBe(`${home.url}/page1`)
  } finally {
    await teardown(context)
  }
})
