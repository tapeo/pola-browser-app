import { test, expect } from '@playwright/test'
import { cleanupUserData, execInTab, invokeFromPage, launchApp, waitFor } from '../harness/app'
import { startServer } from '../harness/server'

test('address bar: shows the domain over the path and marks http pages not secure', async () => {
  const launched = await launchApp()
  try {
    const { page, view } = launched
    await invokeFromPage(page, 'tabs.create', { url: 'http://sub.example.com/login?next=1' })
    await waitFor(async () => {
      const state = await view()
      const id = state.activeTabId
      return Boolean(id && state.tabs[id]?.record.url.startsWith('http://sub.example.com/login'))
    })
    const address = page.locator('.url-address')
    await expect(address.locator('.url-address-subdomain')).toHaveText('sub.')
    await expect(address.locator('.url-address-domain')).toHaveText('example.com')
    await expect(address.locator('.url-address-insecure')).toHaveText('Not secure')
    await expect(address).toHaveAttribute('title', 'http://sub.example.com/login?next=1')
    await expect(address).not.toContainText('/login')
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
  }
})

test('address bar: keeps the last opened address until a page initiated navigation commits', async () => {
  const server = await startServer()
  const other = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const state = await view()
      const id = state.activeTabId
      return Boolean(id && state.tabs[id]?.runtime.loaded && state.tabs[id]?.record.url.endsWith('/page1'))
    })
    const tabId = (await view()).activeTabId as string
    const serverPort = new URL(server.url).port
    const address = page.locator('.url-address')
    const domainText = `127.0.0.1:${serverPort}`
    await expect(address.locator('.url-address-domain')).toHaveText(domainText)

    await execInTab(app, tabId, `location.href = ${JSON.stringify(`${other.url}/slow-page?ms=4000`)}`)
    await waitFor(async () => {
      const state = await view()
      return Boolean(state.tabs[tabId]?.runtime.navigating)
    })
    const pending = await view()
    expect(pending.tabs[tabId].record.url.endsWith('/page1')).toBe(true)
    await expect(address.locator('.url-address-domain')).toHaveText(domainText)
    await expect(address).toHaveAttribute('title', `${server.url}/page1`)

    await invokeFromPage(page, 'tabs.stop')
    await waitFor(async () => {
      const state = await view()
      return Boolean(!state.tabs[tabId]?.runtime.navigating && !state.tabs[tabId]?.runtime.loading)
    })
    const stopped = await view()
    expect(stopped.tabs[tabId].record.url.endsWith('/page1')).toBe(true)
    await expect(address.locator('.url-address-domain')).toHaveText(domainText)
    expect(await execInTab(app, tabId, 'document.title')).toBe('Page one')
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
    await other.close()
  }
})

test('address bar: in a narrow sidebar the subdomain shrinks and the main domain stays whole', async () => {
  const launched = await launchApp()
  try {
    const { page, view } = launched
    await invokeFromPage(page, 'shell.setSidebarWidth', { width: 200 })
    await waitFor(async () => (await view()).settings.sidebarWidth === 200)
    await invokeFromPage(page, 'tabs.create', { url: 'https://accounts.google.com.login-secure.test/path' })
    await waitFor(async () => {
      const state = await view()
      const id = state.activeTabId
      return Boolean(id && state.tabs[id]?.record.url.includes('login-secure.test'))
    })
    const address = page.locator('.url-address')
    await expect(address.locator('.url-address-subdomain')).toHaveText('accounts.google.com.')
    await expect(address.locator('.url-address-domain')).toHaveText('login-secure.test')
    await expect.poll(async () => {
      return address.evaluate((node) => {
        const sub = node.querySelector('.url-address-subdomain')
        const domain = node.querySelector('.url-address-domain')
        if (!sub || !domain) {
          return false
        }
        return sub.scrollWidth > sub.clientWidth && domain.scrollWidth <= domain.clientWidth + 1
      })
    }).toBe(true)
    await page.locator('.url-bar').hover()
    await expect(page.locator('.url-copy')).toBeVisible()
    await expect.poll(async () => {
      return address.evaluate((node) => {
        const domain = node.querySelector('.url-address-domain')
        if (!domain) {
          return false
        }
        return domain.scrollWidth <= domain.clientWidth + 1
      })
    }).toBe(true)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
  }
})
