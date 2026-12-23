import { test, expect } from '@playwright/test'
import { cleanupUserData, execInTab, invokeFromPage, launchApp, waitFor } from '../harness/app'
import { startServer } from '../harness/server'

type Launched = Awaited<ReturnType<typeof launchApp>>

async function openTab(launched: Launched, url: string): Promise<string> {
  const { page, view } = launched
  await invokeFromPage(page, 'tabs.create', { url })
  await waitFor(async () => {
    const state = await view()
    const tabId = state.activeTabId
    return Boolean(tabId && state.tabs[tabId]?.runtime.loaded && state.tabs[tabId].record.url === url)
  })
  return (await launched.view()).activeTabId as string
}

async function badgeOf(launched: Launched, tabId: string): Promise<{ count: number | null } | undefined> {
  return (await launched.view()).tabBadges[tabId]
}

test('notifications: the badge follows setAppBadge, the page title, navigation and unloading', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { app, page, view } = launched
    const tabId = await openTab(launched, `${server.url}/page1`)
    expect(await badgeOf(launched, tabId)).toBeUndefined()

    await execInTab(app, tabId, 'navigator.setAppBadge(5)')
    await waitFor(async () => (await badgeOf(launched, tabId))?.count === 5)

    await execInTab(app, tabId, 'navigator.setAppBadge()')
    await waitFor(async () => {
      const badge = await badgeOf(launched, tabId)
      return badge !== undefined && badge.count === null
    })

    await execInTab(app, tabId, 'navigator.clearAppBadge()')
    await waitFor(async () => (await badgeOf(launched, tabId)) === undefined)

    // The title counts after the first one, and survives a blink shorter than the clear delay.
    await execInTab(app, tabId, "document.title = '(3) Chat'")
    await waitFor(async () => (await badgeOf(launched, tabId))?.count === 3)
    await execInTab(app, tabId, "document.title = 'Chat'")
    await new Promise((resolve) => setTimeout(resolve, 500))
    expect((await badgeOf(launched, tabId))?.count).toBe(3)
    await execInTab(app, tabId, "document.title = '(4) Chat'")
    await waitFor(async () => (await badgeOf(launched, tabId))?.count === 4)
    await execInTab(app, tabId, "document.title = 'Chat'")
    await waitFor(async () => (await badgeOf(launched, tabId)) === undefined, 8000)

    // A number from the API wins over the title.
    await execInTab(app, tabId, "navigator.setAppBadge(9); document.title = '(2) Chat'")
    await waitFor(async () => (await badgeOf(launched, tabId))?.count === 9)

    // Navigating away drops the badge.
    await execInTab(app, tabId, "location.href = '/another'")
    await waitFor(async () => (await view()).tabs[tabId].record.url.endsWith('/another'))
    await waitFor(async () => (await badgeOf(launched, tabId)) === undefined)

    // So does unloading the tab.
    await execInTab(app, tabId, 'navigator.setAppBadge(2)')
    await waitFor(async () => (await badgeOf(launched, tabId))?.count === 2)
    const other = await openTab(launched, `${server.url}/page1`)
    expect(other).not.toBe(tabId)
    await invokeFromPage(page, 'tabs.unload', { tabId })
    await waitFor(async () => (await view()).tabs[tabId].runtime.loaded === false)
    expect(await badgeOf(launched, tabId)).toBeUndefined()
  } finally {
    await launched.app.close()
    await server.close()
    await cleanupUserData(launched.userDataDir)
  }
})

test('notifications: the unread count can be turned off per site', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { app, page, view } = launched
    const tabId = await openTab(launched, `${server.url}/page1`)
    await execInTab(app, tabId, 'navigator.setAppBadge(7)')
    await waitFor(async () => (await badgeOf(launched, tabId))?.count === 7)

    expect(await invokeFromPage(page, 'siteSettings.open', { tabId })).toEqual({ ok: true, result: true })
    await waitFor(async () => (await view()).siteSettings !== null)
    const section = (await view()).siteSettings?.sections.find((item) => item.id === 'notifications')
    expect(section?.rows).toMatchObject([{ id: 'badge', kind: 'switch', value: true }])

    await invokeFromPage(page, 'siteSettings.setOption', { sectionId: 'notifications', optionId: 'badge', value: false })
    await waitFor(async () => (await badgeOf(launched, tabId)) === undefined)
    await invokeFromPage(page, 'siteSettings.setOption', { sectionId: 'notifications', optionId: 'badge', value: true })
    await waitFor(async () => (await badgeOf(launched, tabId))?.count === 7)
  } finally {
    await launched.app.close()
    await server.close()
    await cleanupUserData(launched.userDataDir)
  }
})

test('notifications: an undecided site sees default, and the prompt waits for a user action', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { app } = launched
    const tabId = await openTab(launched, `${server.url}/page1`)
    expect(await execInTab(app, tabId, 'Notification.permission')).toBe('default')
    expect(
      await execInTab(app, tabId, "navigator.permissions.query({ name: 'notifications' }).then((status) => status.state)")
    ).toBe('prompt')
    // Without a user action the request resolves without opening the permission prompt.
    expect(await execInTab(app, tabId, 'Notification.requestPermission()')).toBe('default')
  } finally {
    await launched.app.close()
    await server.close()
    await cleanupUserData(launched.userDataDir)
  }
})

test('notifications: allowed notifications from a tab out of view count once per tag', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { app, page, view } = launched
    const tabId = await openTab(launched, `${server.url}/page1`)
    expect(await invokeFromPage(page, 'siteSettings.open', { tabId })).toEqual({ ok: true, result: true })
    await waitFor(async () => (await view()).siteSettings !== null)
    await invokeFromPage(page, 'siteSettings.setOption', { sectionId: 'permissions', optionId: 'notifications', value: 'allow' })
    await waitFor(async () => {
      const section = (await view()).siteSettings?.sections.find((item) => item.id === 'permissions')
      return section?.rows.find((row) => row.id === 'notifications')?.value === 'allow'
    })
    await invokeFromPage(page, 'siteSettings.close', {})
    await waitFor(async () => (await view()).siteSettings === null)

    // The first tab goes out of view.
    const other = await openTab(launched, `${server.url}/another`)
    expect(other).not.toBe(tabId)

    await execInTab(
      app,
      tabId,
      "new Notification('One', { tag: 'a', silent: true }); new Notification('Again', { tag: 'a', silent: true }); new Notification('Two', { tag: 'b', silent: true }); 1"
    )
    await waitFor(async () => (await badgeOf(launched, tabId))?.count === 2)
    expect(await badgeOf(launched, other)).toBeUndefined()

    // A site that already uses another source keeps that one.
    await execInTab(app, tabId, 'navigator.setAppBadge(8)')
    await waitFor(async () => (await badgeOf(launched, tabId))?.count === 8)
  } finally {
    await launched.app.close()
    await server.close()
    await cleanupUserData(launched.userDataDir)
  }
})
