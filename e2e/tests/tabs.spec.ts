import fs from 'node:fs'
import path from 'node:path'
import { test, expect } from '@playwright/test'
import { cleanupUserData, execInTab, invokeFromPage, launchApp, pressKey, submitNewTabPanel, swipeTab, waitFor } from '../harness/app'
import { startServer } from '../harness/server'

test('tabs: open, pin, unload with ⌘W resets to pinned URL', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const state = await view()
      const ids = Object.keys(state.tabs)
      return ids.length === 1 && state.tabs[ids[0]].runtime.loaded && state.tabs[ids[0]].record.url.endsWith('/page1')
    })
    let state = await view()
    const tabId = Object.keys(state.tabs)[0]
    await waitFor(async () => (await execInTab(app, tabId, 'document.title')) === 'Page one')
    await expect(page.locator('[data-testid="tab-row"].active')).toHaveCount(1)

    await pressKey(app, { keyCode: 'D', modifiers: ['meta'] })
    await waitFor(async () => {
      const current = await view()
      return current.placements[tabId]?.kind === 'pinned' && current.tabs[tabId].record.pinnedUrl.endsWith('/page1')
    })

    await execInTab(app, tabId, "document.getElementById('next').click()")
    await waitFor(async () => {
      const current = await view()
      return current.tabs[tabId].record.url.endsWith('/page2') && current.tabs[tabId].runtime.canGoBack
    })

    await pressKey(app, { keyCode: 'W', modifiers: ['meta'] })
    await waitFor(async () => {
      const current = await view()
      return current.tabs[tabId] && current.tabs[tabId].runtime.loaded === false
    })
    state = await view()
    expect(state.tabs[tabId].runtime.loaded).toBe(false)
    expect(state.tabs[tabId].record.url.endsWith('/page1')).toBe(true)
    const storedHistory = await app.evaluate(
      (_electron, id) => {
        const hook = (globalThis as Record<string, unknown>).__polaE2E as {
          getTabManager: () => { getRecord: (tabId: string) => { history?: unknown } | undefined }
        }
        return hook.getTabManager().getRecord(id)?.history ?? null
      },
      tabId
    )
    expect(storedHistory).toBe(null)
    await expect(page.locator('[data-testid="tab-row"][data-unloaded="true"]')).toHaveCount(1)

    await page.locator('[data-testid="tab-row"]').first().click()
    await waitFor(async () => {
      const current = await view()
      return current.tabs[tabId].runtime.loaded && current.activeTabId === tabId
    })
    await waitFor(async () => (await execInTab(app, tabId, 'document.title')) === 'Page one')
    state = await view()
    expect(state.tabs[tabId].record.url.endsWith('/page1')).toBe(true)
    expect(state.tabs[tabId].runtime.canGoBack).toBe(false)

    await pressKey(app, { keyCode: 'D', modifiers: ['meta'] })
    await waitFor(async () => (await view()).placements[tabId]?.kind === 'regular')
    state = await view()
    expect(state.tabs[tabId].record.pinnedUrl).toBe('')

    const spaceId = state.activeSpaceId
    await invokeFromPage(page, 'tabs.moveTab', { tabId, kind: 'pinned', spaceId, folderId: null })
    await waitFor(async () => (await view()).placements[tabId]?.kind === 'pinned')
    state = await view()
    expect(state.tabs[tabId].record.pinnedUrl).toBe(state.tabs[tabId].record.url)
    expect(state.tabs[tabId].record.pinnedUrl.endsWith('/page1')).toBe(true)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('tabs: ⌘W unload drops the tab from the last-tab history', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    const createLoaded = async (path: string): Promise<string> => {
      const created = await invokeFromPage(page, 'tabs.create', { url: `${server.url}${path}` })
      const tabId = (created as { ok: boolean; result: string }).result
      await waitFor(async () => {
        const state = await view()
        return state.activeTabId === tabId && state.tabs[tabId]?.runtime.loaded === true
      })
      return tabId
    }
    const firstId = await createLoaded('/page1')
    const secondId = await createLoaded('/page2')
    const thirdId = await createLoaded('/page3')

    await invokeFromPage(page, 'tabs.activate', { tabId: secondId })
    await waitFor(async () => (await view()).activeTabId === secondId)
    await new Promise((resolve) => setTimeout(resolve, 150))
    await invokeFromPage(page, 'tabs.activate', { tabId: thirdId })
    await waitFor(async () => (await view()).activeTabId === thirdId)
    await invokeFromPage(page, 'tabs.pinToggle', { tabId: thirdId })
    await waitFor(async () => (await view()).placements[thirdId]?.kind === 'pinned')

    await pressKey(app, { keyCode: 'W', modifiers: ['meta'] })
    await waitFor(async () => {
      const state = await view()
      return state.activeTabId === secondId && state.tabs[thirdId]?.runtime.loaded === false
    })

    await pressKey(app, { keyCode: 'Tab', modifiers: ['control'] })
    await waitFor(async () => (await view()).activeTabId === firstId)
    const state = await view()
    expect(state.activeTabId).toBe(firstId)
    expect(state.tabs[thirdId].runtime.loaded).toBe(false)
    expect(state.tabs[firstId].runtime.loaded).toBe(true)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('touchpad swipe left and right navigates backward and forward', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const state = await view()
      const ids = Object.keys(state.tabs)
      return ids.length === 1 && state.tabs[ids[0]].runtime.loaded && state.tabs[ids[0]].record.url.endsWith('/page1')
    })
    const tabId = Object.keys((await view()).tabs)[0]
    await waitFor(async () => (await execInTab(app, tabId, 'document.title')) === 'Page one')
    await execInTab(app, tabId, "document.getElementById('next').click()")
    await waitFor(async () => {
      const tab = (await view()).tabs[tabId]
      return tab.record.url.endsWith('/page2') && tab.runtime.canGoBack
    })

    await swipeTab(app, tabId, -60)
    await waitFor(async () => {
      const tab = (await view()).tabs[tabId]
      return tab.record.url.endsWith('/page1') && tab.runtime.canGoForward
    })

    await swipeTab(app, tabId, 60)
    await waitFor(async () => {
      const tab = (await view()).tabs[tabId]
      return tab.record.url.endsWith('/page2') && tab.runtime.canGoBack
    })

    await execInTab(
      app,
      tabId,
      `(() => {
        const scroller = document.createElement('div')
        scroller.id = 'swipe-scroller'
        scroller.style.cssText = 'position:fixed;top:0;left:0;z-index:999999;overflow-x:auto;width:300px;height:120px'
        scroller.innerHTML = '<div style="width:3000px;height:120px">wide</div>'
        document.body.appendChild(scroller)
        return new Promise((resolve) => {
          requestAnimationFrame(() => {
            scroller.scrollLeft = 500
            resolve(scroller.scrollLeft)
          })
        })
      })()`
    )
    await swipeTab(app, tabId, -60)
    await new Promise((resolve) => setTimeout(resolve, 300))
    const unchanged = (await view()).tabs[tabId]
    expect(unchanged.record.url.endsWith('/page2')).toBe(true)
    expect(unchanged.runtime.canGoBack).toBe(true)

    await execInTab(
      app,
      tabId,
      `(() => {
        document.getElementById('swipe-scroller').remove()
        const host = document.createElement('div')
        host.style.cssText = 'position:fixed;top:0;left:0;z-index:999999;width:300px;height:120px'
        document.body.appendChild(host)
        const scroller = document.createElement('div')
        scroller.style.cssText = 'overflow-x:auto;width:300px;height:120px'
        const content = document.createElement('div')
        content.style.cssText = 'width:3000px;height:120px'
        content.textContent = 'shadow wide'
        scroller.appendChild(content)
        host.attachShadow({ mode: 'open' }).appendChild(scroller)
        return new Promise((resolve) => {
          requestAnimationFrame(() => {
            scroller.scrollLeft = 500
            resolve(scroller.scrollLeft)
          })
        })
      })()`
    )
    await swipeTab(app, tabId, -60)
    await new Promise((resolve) => setTimeout(resolve, 300))
    const shadowUnchanged = (await view()).tabs[tabId]
    expect(shadowUnchanged.record.url.endsWith('/page2')).toBe(true)
    expect(shadowUnchanged.runtime.canGoBack).toBe(true)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('space: unload unloads pinned and regular tabs without closing them', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view } = launched
    const pinnedCreated = await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    const pinnedId = (pinnedCreated as { ok: boolean; result: string }).result
    await invokeFromPage(page, 'tabs.pinToggle', { tabId: pinnedId })
    const regularCreated = await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page2` })
    const regularId = (regularCreated as { ok: boolean; result: string }).result
    await waitFor(async () => {
      const current = await view()
      return (
        current.placements[pinnedId]?.kind === 'pinned' &&
        current.placements[regularId]?.kind === 'regular' &&
        current.tabs[pinnedId]?.runtime.loaded &&
        current.tabs[regularId]?.runtime.loaded
      )
    })
    const spaceId = (await view()).activeSpaceId

    const unloaded = await invokeFromPage(page, 'spaces.unload', { spaceId })
    expect((unloaded as { ok: boolean }).ok).toBe(true)
    await waitFor(async () => {
      const current = await view()
      return (
        current.tabs[pinnedId]?.runtime.loaded === false &&
        current.tabs[regularId]?.runtime.loaded === false &&
        current.activeTabId === null
      )
    })
    const state = await view()
    expect(Object.keys(state.tabs).sort()).toEqual([pinnedId, regularId].sort())
    expect(state.placements[pinnedId]?.kind).toBe('pinned')
    expect(state.placements[regularId]?.kind).toBe('regular')
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('pinned tab: unload after another origin restores the original favicon', async () => {
  const serverA = await startServer()
  const serverB = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'tabs.create', { url: `${serverA.url}/favicon-a` })
    await waitFor(async () => {
      const state = await view()
      const ids = Object.keys(state.tabs)
      return ids.length === 1 && state.tabs[ids[0]].record.favicon.startsWith('data:image/')
    })
    const tabId = Object.keys((await view()).tabs)[0]
    const faviconA = (await view()).tabs[tabId].record.favicon
    await pressKey(app, { keyCode: 'D', modifiers: ['meta'] })
    await waitFor(async () => {
      const current = await view()
      return current.placements[tabId]?.kind === 'pinned' && current.tabs[tabId].record.pinnedUrl.endsWith('/favicon-a')
    })
    await execInTab(app, tabId, `location.href = ${JSON.stringify(`${serverB.url}/favicon-b`)}`)
    await waitFor(async () => {
      const current = await view()
      return current.tabs[tabId].record.url.includes(serverB.url) && current.tabs[tabId].record.favicon.startsWith('data:image/') && current.tabs[tabId].record.favicon !== faviconA
    })
    await invokeFromPage(page, 'tabs.unload', { tabId })
    await waitFor(async () => !(await view()).tabs[tabId].runtime.loaded)
    let state = await view()
    expect(state.tabs[tabId].record.url.endsWith('/favicon-a')).toBe(true)
    expect(state.tabs[tabId].record.favicon).toBe(faviconA)
    await page.locator('[data-testid="tab-row"]').first().click()
    await waitFor(async () => (await view()).tabs[tabId].runtime.loaded)
    await waitFor(async () => (await view()).tabs[tabId].record.favicon === faviconA)
    state = await view()
    expect(state.tabs[tabId].record.url.endsWith('/favicon-a')).toBe(true)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await serverA.close()
    await serverB.close()
  }
})

test('unpinned tab: ⌘W closes, ⌘⇧T reopens', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const state = await view()
      const ids = Object.keys(state.tabs)
      return ids.length === 1 && state.tabs[ids[0]].runtime.loaded
    })
    const tabId = Object.keys((await view()).tabs)[0]
    await pressKey(app, { keyCode: 'W', modifiers: ['meta'] })
    await waitFor(async () => Object.keys((await view()).tabs).length === 0)
    await pressKey(app, { keyCode: 'T', modifiers: ['meta', 'shift'] })
    await waitFor(async () => {
      const state = await view()
      const ids = Object.keys(state.tabs)
      return ids.length === 1 && state.tabs[ids[0]].placement === null && Boolean(state.placements[ids[0]])
    })
    const newState = await view()
    const newTabId = Object.keys(newState.tabs)[0]
    expect(newTabId).not.toBe(tabId)
    await waitFor(async () => (await view()).tabs[newTabId].runtime.loaded)
    await waitFor(async () => {
      const current = await view()
      return current.tabs[newTabId].record.url.endsWith('/page1')
    })
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('persistence: restart keeps structure and unloaded tabs', async () => {
  const server = await startServer()
  const first = await launchApp()
  const userDataDir = first.userDataDir
  let pinnedId = ''
  try {
    await invokeFromPage(first.page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const state = await first.view()
      const ids = Object.keys(state.tabs)
      return ids.length === 1 && state.tabs[ids[0]].runtime.loaded
    })
    pinnedId = Object.keys((await first.view()).tabs)[0]
    await pressKey(first.app, { keyCode: 'D', modifiers: ['meta'] })
    await waitFor(async () => (await first.view()).placements[pinnedId]?.kind === 'pinned')
    await pressKey(first.app, { keyCode: 'T', modifiers: ['meta'] })
    await waitFor(async () => (await first.view()).newTab.open === true)
    await submitNewTabPanel(first.app, `${server.url}/page2`)
    await waitFor(async () => {
      const state = await first.view()
      return Object.keys(state.tabs).length === 2 && state.activeTabId !== null && state.activeTabId !== pinnedId
    })
    await waitFor(async () => (await first.view()).tabs[(await first.view()).activeTabId as string].runtime.loaded)
  } finally {
    await first.app.close()
  }
  const second = await launchApp({ userDataDir })
  try {
    await waitFor(async () => {
      const state = await second.view()
      return state.ready && Object.keys(state.tabs).length === 2
    })
    const state = await second.view()
    expect(state.placements[pinnedId]?.kind).toBe('pinned')
    expect(state.tabs[pinnedId].runtime.loaded).toBe(false)
    const activeId = state.activeTabId as string
    expect(activeId).not.toBe(pinnedId)
    expect(state.tabs[activeId].runtime.loaded).toBe(true)
    await expect(second.page.locator('[data-testid="tab-row"][data-unloaded="true"]')).toHaveCount(1)
  } finally {
    await second.app.close()
    await cleanupUserData(userDataDir)
    await server.close()
  }
})

test('pinned tab: sidebar unload button unloads without reactivating', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const state = await view()
      const ids = Object.keys(state.tabs)
      return ids.length === 1 && state.tabs[ids[0]].runtime.loaded
    })
    const tabId = Object.keys((await view()).tabs)[0]
    await pressKey(app, { keyCode: 'D', modifiers: ['meta'] })
    await waitFor(async () => (await view()).placements[tabId]?.kind === 'pinned')
    const row = page.locator('[data-testid="tab-row"]').first()
    await row.hover()
    await row.getByLabel('Unload tab').click()
    await waitFor(async () => (await view()).tabs[tabId].runtime.loaded === false)
    await new Promise((resolve) => setTimeout(resolve, 500))
    const state = await view()
    expect(state.tabs[tabId].runtime.loaded).toBe(false)
    await expect(page.locator('[data-testid="tab-row"][data-unloaded="true"]')).toHaveCount(1)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('pinned tab: hovering an inactive row unloads it without activating', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const state = await view()
      const ids = Object.keys(state.tabs)
      return ids.length === 1 && state.tabs[ids[0]].runtime.loaded
    })
    const pinnedId = Object.keys((await view()).tabs)[0]
    await pressKey(app, { keyCode: 'D', modifiers: ['meta'] })
    await waitFor(async () => (await view()).placements[pinnedId]?.kind === 'pinned')

    const pinnedRow = page.locator('[data-testid="tab-row"]').first()
    await expect(pinnedRow.getByLabel('Unload tab')).toHaveCount(1)
    await expect(pinnedRow.getByLabel('Close tab')).toHaveCount(0)

    await pressKey(app, { keyCode: 'T', modifiers: ['meta'] })
    await waitFor(async () => (await view()).newTab.open === true)
    await submitNewTabPanel(app, `${server.url}/page2`)
    await waitFor(async () => {
      const state = await view()
      const activeId = state.activeTabId
      return Object.keys(state.tabs).length === 2 && activeId !== null && activeId !== pinnedId && state.tabs[activeId].runtime.loaded
    })

    await pinnedRow.hover()
    await expect(pinnedRow.getByLabel('Unload tab')).toBeVisible()
    await expect(pinnedRow.getByLabel('Close tab')).toHaveCount(0)
    await pinnedRow.getByLabel('Unload tab').click()
    await waitFor(async () => {
      const state = await view()
      return Object.keys(state.tabs).length === 2 && state.activeTabId !== pinnedId && state.tabs[pinnedId].runtime.loaded === false
    })
    await expect(page.locator('[data-testid="tab-row"]')).toHaveCount(2)
    await expect(page.locator('[data-testid="tab-row"][data-unloaded="true"]')).toHaveCount(1)
    await pinnedRow.hover()
    await expect(pinnedRow.getByLabel('Unload tab')).toHaveCount(0)
    await expect(pinnedRow.getByLabel('Close tab')).toHaveCount(0)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('favicon: updates on navigation, ignores stale fetches and clears without icon', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/favicon-a` })
    await waitFor(async () => {
      const state = await view()
      const ids = Object.keys(state.tabs)
      return ids.length === 1 && state.tabs[ids[0]].record.url.endsWith('/favicon-a')
    })
    let tabId = Object.keys((await view()).tabs)[0]
    const navigate = async (path: string): Promise<void> => {
      await execInTab(app, tabId, `location.href = ${JSON.stringify(`${server.url}${path}`)}`)
      await waitFor(async () => {
        const state = await view()
        const ids = Object.keys(state.tabs)
        return ids.length === 1 && state.tabs[ids[0]].record.url.endsWith(path)
      })
    }
    await waitFor(async () => {
      const record = (await view()).tabs[tabId].record
      return record.title === 'Favicon A' && record.favicon.startsWith('data:image/')
    })
    const faviconA = (await view()).tabs[tabId].record.favicon

    await navigate('/favicon-slow')
    await waitFor(async () => server.requests.includes('/favicon-slow.png'))
    await navigate('/favicon-b')
    await waitFor(async () => {
      const record = (await view()).tabs[tabId].record
      return record.title === 'Favicon B' && record.favicon.startsWith('data:image/') && record.favicon !== faviconA
    })
    const faviconB = (await view()).tabs[tabId].record.favicon
    await new Promise((resolve) => setTimeout(resolve, 2000))
    const afterDelay = (await view()).tabs[tabId].record.favicon
    expect(afterDelay).toBe(faviconB)

    await navigate('/favicon-none')
    await waitFor(async () => {
      const record = (await view()).tabs[tabId].record
      return record.title === 'No favicon' && record.favicon === ''
    })
    tabId = Object.keys((await view()).tabs)[0]
    expect((await view()).tabs[tabId].record.favicon).toBe('')

    await navigate('/favicon-default')
    await waitFor(async () => {
      const record = (await view()).tabs[tabId].record
      return record.title === 'Favicon default' && record.favicon.startsWith('data:image/')
    })
    const icoFavicon = (await view()).tabs[tabId].record.favicon
    expect(icoFavicon).not.toBe(faviconA)
    expect(icoFavicon).not.toBe(faviconB)

    await navigate('/favicon-svg-only')
    await waitFor(async () => {
      const record = (await view()).tabs[tabId].record
      return record.title === 'Favicon SVG only' && record.favicon.startsWith('data:image/svg+xml') && record.favicon !== icoFavicon
    })

    await navigate('/favicon-dynamic')
    await waitFor(async () => {
      const record = (await view()).tabs[tabId].record
      return record.title === 'Favicon dynamic' && record.favicon === faviconA
    })
    await waitFor(async () => (await view()).tabs[tabId].record.favicon === faviconB)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('favicon: picks the first page link, converts blobs and accepts SVG', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/favicon-a` })
    await waitFor(async () => {
      const state = await view()
      const ids = Object.keys(state.tabs)
      return ids.length === 1 && state.tabs[ids[0]].record.favicon.startsWith('data:image/')
    })
    const tabId = Object.keys((await view()).tabs)[0]
    const faviconA = (await view()).tabs[tabId].record.favicon
    const navigate = async (path: string): Promise<void> => {
      await execInTab(app, tabId, `location.href = ${JSON.stringify(`${server.url}${path}`)}`)
      await waitFor(async () => {
        const state = await view()
        return state.tabs[tabId].record.url.endsWith(path)
      })
    }
    await navigate('/favicon-b')
    await waitFor(async () => {
      const record = (await view()).tabs[tabId].record
      return record.title === 'Favicon B' && record.favicon.startsWith('data:image/') && record.favicon !== faviconA
    })
    const faviconB = (await view()).tabs[tabId].record.favicon
    await navigate('/favicon-multi')
    await waitFor(async () => {
      const record = (await view()).tabs[tabId].record
      return record.title === 'Favicon multi' && record.favicon === faviconB
    })
    await navigate('/favicon-blob')
    await waitFor(async () => {
      const record = (await view()).tabs[tabId].record
      return (
        record.title === 'Favicon blob' &&
        record.favicon.startsWith('data:image/png') &&
        record.favicon !== faviconA &&
        record.favicon !== faviconB
      )
    })
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('favicon: blinking icons keep the base icon and post-load changes stay in memory', async () => {
  const server = await startServer()
  const launched = await launchApp()
  const userDataDir = launched.userDataDir
  let tabId = ''
  let baseFavicon = ''
  try {
    await invokeFromPage(launched.page, 'tabs.create', { url: `${server.url}/favicon-a` })
    await waitFor(async () => {
      const state = await launched.view()
      const ids = Object.keys(state.tabs)
      return ids.length === 1 && state.tabs[ids[0]].record.favicon.startsWith('data:image/')
    })
    tabId = Object.keys((await launched.view()).tabs)[0]
    await execInTab(launched.app, tabId, `location.href = ${JSON.stringify(`${server.url}/favicon-blink`)}`)
    await waitFor(async () => {
      const state = await launched.view()
      return state.tabs[tabId].record.url.endsWith('/favicon-blink') && state.tabs[tabId].record.favicon.startsWith('data:image/')
    })
    await invokeFromPage(launched.page, 'tabs.create', { url: `${server.url}/page2` })
    await waitFor(async () => {
      const state = await launched.view()
      return state.tabs[tabId].runtime.liveFavicon !== ''
    }, 20000)
    baseFavicon = (await launched.view()).tabs[tabId].record.favicon
    await new Promise((resolve) => setTimeout(resolve, 800))
    expect((await launched.view()).tabs[tabId].record.favicon).toBe(baseFavicon)
    await invokeFromPage(launched.page, 'tabs.unload', { tabId })
    await waitFor(async () => {
      const state = await launched.view()
      return state.tabs[tabId].runtime.liveFavicon === ''
    })
  } finally {
    await launched.app.close()
  }
  try {
    const second = await launchApp({ userDataDir })
    try {
      const record = (await second.view()).tabs[tabId]?.record
      expect(record?.favicon).toBe(baseFavicon)
    } finally {
      await second.app.close()
    }
  } finally {
    await cleanupUserData(userDataDir)
    await server.close()
  }
})

test('favicon: replaces a stale saved favicon when the page reloads', async () => {
  const server = await startServer()
  const first = await launchApp()
  const userDataDir = first.userDataDir
  let faviconA = ''
  let tabId = ''
  try {
    await invokeFromPage(first.page, 'tabs.create', { url: `${server.url}/favicon-a` })
    await waitFor(async () => {
      const state = await first.view()
      const ids = Object.keys(state.tabs)
      return ids.length === 1 && state.tabs[ids[0]].record.favicon.startsWith('data:image/')
    }, 15000)
    tabId = Object.keys((await first.view()).tabs)[0]
    faviconA = (await first.view()).tabs[tabId].record.favicon
  } finally {
    await first.app.close()
  }
  try {
    const statePath = path.join(userDataDir, 'state.json')
    const raw = JSON.parse(fs.readFileSync(statePath, 'utf8'))
    const stored = raw.slices.tabs.data.tabs[tabId]
    stored.favicon = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR4nGPQCLhDEmIY1TCqYfhqAAANiFQQvOkcpQAAAABJRU5ErkJggg=='
    fs.writeFileSync(statePath, JSON.stringify(raw))

    const second = await launchApp({ userDataDir })
    try {
      await waitFor(async () => {
        const record = (await second.view()).tabs[tabId]?.record
        return Boolean(record) && record.title === 'Favicon A' && record.favicon === faviconA
      }, 15000)
    } finally {
      await second.app.close()
    }
  } finally {
    await cleanupUserData(userDataDir)
    await server.close()
  }
})

test('favicon: shows a spinner while pending and a globe when there is no icon', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/favicon-a` })
    await waitFor(async () => {
      const state = await view()
      const ids = Object.keys(state.tabs)
      return ids.length === 1 && state.tabs[ids[0]].record.favicon.startsWith('data:image/')
    })
    const tabId = Object.keys((await view()).tabs)[0]
    await expect(page.locator('[data-testid="tab-row"] .tab-favicon-image-loaded')).toHaveCount(1)

    await execInTab(app, tabId, `location.href = ${JSON.stringify(`${server.url}/slow-page`)}`)
    await waitFor(async () => {
      const state = await view()
      return state.tabs[tabId].runtime.navigating && state.tabs[tabId].runtime.faviconPending && state.tabs[tabId].record.favicon === ''
    })
    expect((await view()).tabs[tabId].record.url.endsWith('/favicon-a')).toBe(true)
    await expect(page.locator('[data-testid="tab-row"] .tab-favicon-pending')).toHaveCount(1)
    await expect(page.locator('[data-testid="tab-row"] .tab-favicon-image')).toHaveCount(0)

    await waitFor(async () => {
      const state = await view()
      return state.tabs[tabId].record.title === 'Slow page' && state.tabs[tabId].record.favicon.startsWith('data:image/') && state.tabs[tabId].runtime.faviconPending === false
    })
    await expect(page.locator('[data-testid="tab-row"] .tab-favicon-image-loaded')).toHaveCount(1)

    await execInTab(app, tabId, `location.href = ${JSON.stringify(`${server.url}/favicon-none`)}`)
    await waitFor(async () => {
      const state = await view()
      return state.tabs[tabId].record.title === 'No favicon' && state.tabs[tabId].record.favicon === '' && state.tabs[tabId].runtime.faviconPending === false
    })
    await expect(page.locator('[data-testid="tab-row"] .tab-favicon-globe')).toHaveCount(1)
    await expect(page.locator('[data-testid="tab-row"] .tab-favicon-fallback')).toHaveCount(0)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('tab switch: a slow unloaded tab hides the previous page after the loading delay', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    const visible = (tabId: string) =>
      app.evaluate((_electron, id) => {
        const hook = (globalThis as Record<string, unknown>).__polaE2E as {
          getTabManager: () => { runtimes: Map<string, { view: Electron.WebContentsView | null }> }
        }
        const entry = hook.getTabManager().runtimes.get(id)
        return Boolean(entry?.view?.getVisible())
      }, tabId) as Promise<boolean>
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const state = await view()
      const ids = Object.keys(state.tabs)
      return ids.length === 1 && state.tabs[ids[0]].runtime.loaded
    })
    const firstTab = Object.keys((await view()).tabs)[0]
    await waitFor(async () => visible(firstTab), 3000)
    const slowCreated = (await invokeFromPage(page, 'tabs.create', {
      url: `${server.url}/slow-page?ms=900`,
      background: true
    })) as { ok: boolean; result: string }
    const slowTab = slowCreated.result
    expect(await visible(firstTab)).toBe(true)

    await invokeFromPage(page, 'tabs.activate', { tabId: slowTab })
    await waitFor(async () => !(await visible(firstTab)), 3000)
    expect(await visible(slowTab)).toBe(false)
    expect((await view()).tabs[slowTab].runtime.navigating).toBe(true)

    await waitFor(async () => visible(slowTab), 5000)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('tab switch: switching away before the delay keeps the current page visible', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    const visible = (tabId: string) =>
      app.evaluate((_electron, id) => {
        const hook = (globalThis as Record<string, unknown>).__polaE2E as {
          getTabManager: () => { runtimes: Map<string, { view: Electron.WebContentsView | null }> }
        }
        const entry = hook.getTabManager().runtimes.get(id)
        return Boolean(entry?.view?.getVisible())
      }, tabId) as Promise<boolean>
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const state = await view()
      const ids = Object.keys(state.tabs)
      return ids.length === 1 && state.tabs[ids[0]].runtime.loaded
    })
    const firstTab = Object.keys((await view()).tabs)[0]
    await waitFor(async () => visible(firstTab), 3000)
    const slowCreated = (await invokeFromPage(page, 'tabs.create', {
      url: `${server.url}/slow-page?ms=1500`,
      background: true
    })) as { ok: boolean; result: string }
    const slowTab = slowCreated.result

    await invokeFromPage(page, 'tabs.activate', { tabId: slowTab })
    await invokeFromPage(page, 'tabs.activate', { tabId: firstTab })
    await new Promise((resolve) => setTimeout(resolve, 400))
    expect((await view()).activeTabId).toBe(firstTab)
    expect(await visible(firstTab)).toBe(true)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('tab press: a primary press starts loading an unloaded tab without switching to it', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view } = launched
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const state = await view()
      const ids = Object.keys(state.tabs)
      return ids.length === 1 && state.tabs[ids[0]].runtime.loaded
    })
    const firstTab = Object.keys((await view()).tabs)[0]
    const backgroundCreated = (await invokeFromPage(page, 'tabs.create', {
      url: `${server.url}/page2`,
      background: true
    })) as { ok: boolean; result: string }
    const backgroundTab = backgroundCreated.result
    await waitFor(async () => (await view()).tabs[backgroundTab].runtime.loaded === false)

    await page.locator('[data-testid="tab-row"]').nth(1).dispatchEvent('pointerdown', { button: 0 })
    await waitFor(async () => (await view()).tabs[backgroundTab].runtime.loaded === true)
    const state = await view()
    expect(state.activeTabId).toBe(firstTab)
    expect(state.tabs[backgroundTab].runtime.loaded).toBe(true)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})
