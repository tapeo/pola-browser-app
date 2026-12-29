import { test, expect, type ElectronApplication, type Page } from '@playwright/test'
import {
  cleanupUserData,
  execInNewTab,
  execInTab,
  invokeFromPage,
  launchApp,
  submitNewTabPanel,
  waitFor
} from '../harness/app'
import { startServer } from '../harness/server'

async function createdTab(page: Page, url: string): Promise<string> {
  const created = await invokeFromPage(page, 'tabs.create', { url })
  return (created as { ok: boolean; result: string }).result
}

async function waitForSelectedInput(app: ElectronApplication, expectedSuffix: string): Promise<void> {
  await waitFor(async () => {
    const snapshot = (await execInNewTab(
      app,
      `(() => {
        const input = document.querySelector('.new-tab-input')
        if (!input) return null
        return { value: input.value, start: input.selectionStart, end: input.selectionEnd }
      })()`
    )) as { value: string; start: number | null; end: number | null } | null
    return Boolean(
      snapshot &&
        snapshot.value.endsWith(expectedSuffix) &&
        snapshot.start === 0 &&
        snapshot.end === snapshot.value.length
    )
  })
}

test('pinned URL: editing a loaded tab keeps its page and saves a normalized address', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { app, page, view } = launched
    const tabId = await createdTab(page, `${server.url}/page1`)
    await waitFor(async () => {
      const state = await view()
      return state.activeTabId === tabId && state.tabs[tabId].runtime.loaded
    })
    await invokeFromPage(page, 'tabs.pinToggle', { tabId })
    await waitFor(async () => (await view()).placements[tabId]?.kind === 'pinned')

    await execInTab(app, tabId, "document.getElementById('next').click()")
    await waitFor(async () => (await view()).tabs[tabId].record.url.endsWith('/page2'))

    const opened = await invokeFromPage(page, 'navigation.editPinnedUrl', { tabId })
    expect((opened as { ok: boolean }).ok).toBe(true)
    await waitFor(async () => {
      const state = await view()
      return (
        state.newTab.open &&
        state.newTab.mode === 'pinned' &&
        state.newTab.tabId === tabId &&
        state.newTab.url.endsWith('/page1')
      )
    })
    await waitForSelectedInput(app, '/page1')
    const profileRows = await execInNewTab(app, `document.querySelectorAll('.new-tab-profile-row').length`)
    expect(Number(profileRows)).toBe(0)

    const beforeFavicon = (await view()).tabs[tabId].record.pinnedFavicon
    await submitNewTabPanel(app, 'just some words')
    await waitFor(async () => {
      const state = await view()
      const errorText = await execInNewTab(app, `document.querySelector('.new-tab-error')?.textContent ?? ''`)
      return (
        state.newTab.open &&
        String(errorText).includes('valid address') &&
        state.tabs[tabId].record.pinnedUrl.endsWith('/page1')
      )
    })

    const redirectUrl = `${server.url.replace('127.0.0.1', 'localhost')}/redirect?to=/favicon-a`
    await submitNewTabPanel(app, redirectUrl)
    await waitFor(async () => {
      const state = await view()
      return (
        !state.newTab.open &&
        state.tabs[tabId].record.pinnedUrl === new URL(redirectUrl).toString() &&
        state.tabs[tabId].record.url.endsWith('/page2') &&
        state.tabs[tabId].runtime.loaded
      )
    })
    await waitFor(async () => {
      const favicon = (await view()).tabs[tabId].record.pinnedFavicon
      return favicon !== '' && favicon !== beforeFavicon
    })

    await invokeFromPage(page, 'tabs.restorePinnedUrl', { tabId })
    await waitFor(async () => {
      const state = await view()
      return state.tabs[tabId].record.url.endsWith('/favicon-a') && state.tabs[tabId].runtime.loaded
    })
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('pinned URL: editing another tab while a different tab is active moves an unloaded tab still on the old pinned URL', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { app, page, view } = launched
    const firstTab = await createdTab(page, `${server.url}/page1`)
    await waitFor(async () => {
      const state = await view()
      return state.activeTabId === firstTab && state.tabs[firstTab].runtime.loaded
    })
    await invokeFromPage(page, 'tabs.pinToggle', { tabId: firstTab })
    await waitFor(async () => (await view()).placements[firstTab]?.kind === 'pinned')
    await invokeFromPage(page, 'tabs.unload', { tabId: firstTab })
    await waitFor(async () => {
      const state = await view()
      return (
        !state.tabs[firstTab].runtime.loaded &&
        state.tabs[firstTab].record.url.endsWith('/page1') &&
        state.tabs[firstTab].record.pinnedUrl.endsWith('/page1')
      )
    })

    const secondTab = await createdTab(page, `${server.url}/page2`)
    await waitFor(async () => {
      const state = await view()
      return state.activeTabId === secondTab && state.tabs[secondTab].runtime.loaded
    })

    await invokeFromPage(page, 'navigation.editPinnedUrl', { tabId: firstTab })
    await waitFor(async () => {
      const state = await view()
      return (
        state.newTab.open &&
        state.newTab.mode === 'pinned' &&
        state.newTab.tabId === firstTab &&
        state.activeTabId === secondTab &&
        state.newTab.url.endsWith('/page1')
      )
    })
    await waitForSelectedInput(app, '/page1')
    await submitNewTabPanel(app, `${server.url}/page2`)
    await waitFor(async () => {
      const state = await view()
      return (
        !state.newTab.open &&
        state.tabs[firstTab].record.pinnedUrl.endsWith('/page2') &&
        state.tabs[firstTab].record.url.endsWith('/page2') &&
        !state.tabs[firstTab].runtime.loaded &&
        state.tabs[secondTab].record.url.endsWith('/page2')
      )
    })
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('pinned URL: an essential tab accepts a new pinned URL without changing its current page', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { app, page, view } = launched
    const tabId = await createdTab(page, `${server.url}/page1`)
    await waitFor(async () => {
      const state = await view()
      return state.activeTabId === tabId && state.tabs[tabId].runtime.loaded
    })
    await invokeFromPage(page, 'tabs.makeEssential', { tabId })
    await waitFor(async () => (await view()).placements[tabId]?.kind === 'essential')
    await execInTab(app, tabId, "document.getElementById('next').click()")
    await waitFor(async () => (await view()).tabs[tabId].record.url.endsWith('/page2'))

    await invokeFromPage(page, 'navigation.editPinnedUrl', { tabId })
    await waitFor(async () => {
      const state = await view()
      return state.newTab.open && state.newTab.mode === 'pinned' && state.newTab.tabId === tabId
    })
    await waitForSelectedInput(app, '/page1')
    await submitNewTabPanel(app, `${server.url}/favicon-a`)
    await waitFor(async () => {
      const state = await view()
      return (
        !state.newTab.open &&
        state.tabs[tabId].record.pinnedUrl.endsWith('/favicon-a') &&
        state.tabs[tabId].record.url.endsWith('/page2') &&
        state.tabs[tabId].runtime.loaded
      )
    })
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})
