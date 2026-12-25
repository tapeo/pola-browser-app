import { test, expect } from '@playwright/test'
import { cleanupUserData, execInTab, invokeFromPage, launchApp, waitFor } from '../harness/app'
import { startPushServer, type PushSubscriptionJson } from '../harness/push-server'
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

async function allowNotifications(launched: Launched, tabId: string): Promise<void> {
  const { page, view } = launched
  expect(await invokeFromPage(page, 'siteSettings.open', { tabId })).toEqual({ ok: true, result: true })
  await waitFor(async () => (await view()).siteSettings !== null)
  await invokeFromPage(page, 'siteSettings.setOption', { sectionId: 'permissions', optionId: 'notifications', value: 'allow' })
  await waitFor(async () => {
    const section = (await view()).siteSettings?.sections.find((item) => item.id === 'permissions')
    return section?.rows.find((row) => row.id === 'notifications')?.value === 'allow'
  })
  await invokeFromPage(page, 'siteSettings.close', {})
  await waitFor(async () => (await view()).siteSettings === null)
}

async function subscribe(launched: Launched, tabId: string): Promise<PushSubscriptionJson> {
  const json = (await execInTab(
    launched.app,
    tabId,
    `window.ready
      .then((registration) => registration.pushManager.subscribe({ userVisibleOnly: true }))
      .then((subscription) => subscription.toJSON(), (error) => ({ error: String(error && error.name) + ': ' + String(error && error.message) }))`,
    true
  )) as PushSubscriptionJson & { error?: string }
  if (json.error) {
    throw new Error(json.error)
  }
  return json
}

interface LogEntry {
  type: string
  text?: string | null
  bytes?: number[] | null
  shown?: string[]
  title?: string
  action?: string
}

async function readLog(launched: Launched, tabId: string): Promise<LogEntry[]> {
  const entries = (await execInTab(launched.app, tabId, 'window.readLog()')) as LogEntry[]
  return entries
}

async function setup(): Promise<{
  site: Awaited<ReturnType<typeof startServer>>
  push: Awaited<ReturnType<typeof startPushServer>>
  launched: Launched
  tabId: string
  close: () => Promise<void>
}> {
  const site = await startServer()
  const push = await startPushServer()
  const launched = await launchApp({ env: { POLA_PUSH_SERVER_URL: push.wsUrl } })
  const tabId = await openTab(launched, `${site.url}/push-page`)
  await allowNotifications(launched, tabId)
  return {
    site,
    push,
    launched,
    tabId,
    close: async () => {
      await launched.app.close()
      await push.close()
      await site.close()
      await cleanupUserData(launched.userDataDir)
    }
  }
}

test('web push: subscribing, receiving text and binary pushes, and unsubscribing', async () => {
  const env = await setup()
  try {
    const { launched, tabId, push } = env
    expect(await execInTab(launched.app, tabId, 'window.ready.then((r) => r.pushManager.permissionState({ userVisibleOnly: true }))')).toBe(
      'granted'
    )
    const subscription = await subscribe(launched, tabId)
    expect(subscription.endpoint.startsWith(push.url)).toBe(true)
    expect(push.registers).toHaveLength(1)

    expect(await push.send(subscription, JSON.stringify({ title: 'Hello', body: 'World' }))).toBe(201)
    await waitFor(async () => (await readLog(launched, tabId)).some((entry) => entry.type === 'push'))
    const first = (await readLog(launched, tabId)).find((entry) => entry.type === 'push')
    expect(JSON.parse(first?.text ?? '{}')).toEqual({ title: 'Hello', body: 'World' })
    expect(first?.shown).toContain('Hello')
    await waitFor(async () => push.acks.some((ack) => ack.code === 100))

    await push.send(subscription, new Uint8Array([0, 255, 1, 2, 128]))
    await waitFor(async () => (await readLog(launched, tabId)).some((entry) => entry.bytes?.length === 5))
    const binary = (await readLog(launched, tabId)).find((entry) => entry.bytes?.length === 5)
    expect(binary?.bytes).toEqual([0, 255, 1, 2, 128])

    expect(
      await execInTab(launched.app, tabId, 'window.ready.then((r) => r.pushManager.getSubscription()).then((s) => s && s.endpoint)')
    ).toBe(subscription.endpoint)
    expect(
      await execInTab(launched.app, tabId, 'window.ready.then((r) => r.pushManager.getSubscription()).then((s) => s.unsubscribe())')
    ).toBe(true)
    await waitFor(async () => push.unregisters.length === 1)
    expect(await execInTab(launched.app, tabId, 'window.ready.then((r) => r.pushManager.getSubscription())')).toBeNull()
  } finally {
    await env.close()
  }
})

test('web push: a push reaches the worker with no page open, and survives a restart', async () => {
  const env = await setup()
  let relaunched: Launched | null = null
  try {
    const { launched, tabId, push, site } = env
    const subscription = await subscribe(launched, tabId)
    await push.send(subscription, JSON.stringify({ title: 'First', body: 'x' }))
    await waitFor(async () => (await readLog(launched, tabId)).some((entry) => entry.text?.includes('First')))

    // The page goes away; the worker still receives the push.
    const other = await openTab(launched, `${site.url}/another`)
    expect(other).not.toBe(tabId)
    await invokeFromPage(launched.page, 'tabs.unload', { tabId })
    await waitFor(async () => (await launched.view()).tabs[tabId].runtime.loaded === false)
    await push.send(subscription, JSON.stringify({ title: 'Second', body: 'y' }))
    await waitFor(async () => push.acks.filter((ack) => ack.code === 100).length >= 2)

    // Restart the app on the same data: the subscription is still registered.
    const userDataDir = launched.userDataDir
    await launched.app.close()
    const hellosBefore = push.hellos.length
    relaunched = await launchApp({ userDataDir, env: { POLA_PUSH_SERVER_URL: push.wsUrl } })
    await waitFor(async () => push.hellos.length > hellosBefore)
    const last = push.hellos[push.hellos.length - 1]
    expect(last.uaid).not.toBeNull()
    expect(last.channelIDs).toHaveLength(1)
    await push.send(subscription, JSON.stringify({ title: 'Third', body: 'z' }))
    await waitFor(async () => push.acks.filter((ack) => ack.code === 100).length >= 3)
    const reopened = await openTab(relaunched, `${site.url}/push-page`)
    await waitFor(async () => {
      const log = await readLog(relaunched as Launched, reopened)
      const texts = log.map((entry) => entry.text ?? '').join(' ')
      return texts.includes('First') && texts.includes('Second') && texts.includes('Third')
    })
  } finally {
    if (relaunched) {
      await relaunched.app.close()
    }
    await env.push.close()
    await env.site.close()
    await cleanupUserData(env.launched.userDataDir)
    // The first instance was closed above, or is closed here when the test failed before that.
    await env.launched.app.close().catch(() => undefined)
  }
})

test('web push: clicking a notification reaches the worker and can open a tab', async () => {
  const env = await setup()
  try {
    const { launched, tabId, push, site } = env
    const subscription = await subscribe(launched, tabId)
    await push.send(subscription, JSON.stringify({ title: 'Clickable', body: 'c' }))
    const titles = async (): Promise<string[]> =>
      (await launched.app.evaluate(() => (globalThis as any).__polaWebPushE2E.titles())) as string[]
    await waitFor(async () => (await titles()).includes('Clickable'))

    expect(await launched.app.evaluate(() => (globalThis as any).__polaWebPushE2E.click('Clickable'))).toBe(true)
    await waitFor(async () => (await readLog(launched, tabId)).some((entry) => entry.type === 'click' && entry.title === 'Clickable'))
    await waitFor(async () => !(await titles()).includes('Clickable'))

    await push.send(subscription, JSON.stringify({ title: 'Opener', body: 'o' }))
    await waitFor(async () => (await titles()).includes('Opener'))
    expect(await launched.app.evaluate(() => (globalThis as any).__polaWebPushE2E.click('Opener', 'open'))).toBe(true)
    await waitFor(async () => {
      const state = await launched.view()
      const active = state.activeTabId
      return Boolean(active && state.tabs[active]?.record.url === `${site.url}/another`)
    })
  } finally {
    await env.close()
  }
})

test('web push: a site without the notification permission cannot subscribe', async () => {
  const site = await startServer()
  const push = await startPushServer()
  const launched = await launchApp({ env: { POLA_PUSH_SERVER_URL: push.wsUrl } })
  try {
    const tabId = await openTab(launched, `${site.url}/push-page`)
    const outcome = await execInTab(
      launched.app,
      tabId,
      `window.ready
        .then((registration) => registration.pushManager.subscribe({ userVisibleOnly: true }))
        .then(() => 'subscribed', (error) => error.name)`
    )
    expect(outcome).not.toBe('subscribed')
    expect(push.registers).toHaveLength(0)
  } finally {
    await launched.app.close()
    await push.close()
    await site.close()
    await cleanupUserData(launched.userDataDir)
  }
})

test('web push: taking the permission back drops the subscription and closes notifications', async () => {
  const env = await setup()
  try {
    const { launched, tabId, push } = env
    const subscription = await subscribe(launched, tabId)
    await push.send(subscription, JSON.stringify({ title: 'Soon gone', body: 'x' }))
    const titles = async (): Promise<string[]> =>
      (await launched.app.evaluate(() => (globalThis as any).__polaWebPushE2E.titles())) as string[]
    await waitFor(async () => (await titles()).includes('Soon gone'))

    const { page, view } = launched
    expect(await invokeFromPage(page, 'siteSettings.open', { tabId })).toEqual({ ok: true, result: true })
    await waitFor(async () => (await view()).siteSettings !== null)
    await invokeFromPage(page, 'siteSettings.setOption', { sectionId: 'permissions', optionId: 'notifications', value: 'block' })
    await waitFor(async () => push.unregisters.length === 1)
    await waitFor(async () => !(await titles()).includes('Soon gone'))
    expect(await execInTab(launched.app, tabId, 'window.ready.then((r) => r.pushManager.getSubscription())')).toBeNull()
  } finally {
    await env.close()
  }
})

test('web push: the page can show notifications through its registration and a worker can set the badge', async () => {
  const env = await setup()
  try {
    const { launched, tabId, site } = env
    const titles = async (): Promise<string[]> =>
      (await launched.app.evaluate(() => (globalThis as any).__polaWebPushE2E.titles())) as string[]
    await execInTab(
      launched.app,
      tabId,
      `window.ready.then((r) => r.showNotification('From page', { body: 'b', tag: 'p', actions: [{ action: 'a', title: 'A' }] })).then(() => 1)`
    )
    await waitFor(async () => (await titles()).includes('From page'))
    expect(
      await execInTab(launched.app, tabId, `window.ready.then((r) => r.getNotifications({ tag: 'p' })).then((list) => list.map((n) => n.title))`)
    ).toEqual(['From page'])
    // A click is delivered to the registration's worker.
    expect(await launched.app.evaluate(() => (globalThis as any).__polaWebPushE2E.click('From page'))).toBe(true)
    await waitFor(async () => (await readLog(launched, tabId)).some((entry) => entry.type === 'click' && entry.title === 'From page'))

    // With the tab out of view, a notification of the site counts on its badge.
    const other = await openTab(launched, `${site.url}/another`)
    expect(other).not.toBe(tabId)
    // "From page" counts too when the test window never had the focus.
    const seen = (await launched.view()).tabBadges[tabId]?.count ?? 0
    await execInTab(launched.app, tabId, `window.ready.then((r) => r.showNotification('Unseen', { tag: 'u' })).then(() => 1)`)
    await waitFor(async () => (await launched.view()).tabBadges[tabId]?.count === seen + 1)
  } finally {
    await env.close()
  }
})
