import { test, expect } from '@playwright/test'
import {
  cleanupUserData,
  execInNewTab,
  invokeFromPage,
  launchApp,
  pressEscapeInNewTabPanel,
  pressKey,
  submitNewTabPanel,
  waitFor
} from '../harness/app'
import { startServer } from '../harness/server'

test('new tab: ⌘T opens and closes the panel, Enter creates the tab', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const state = await view()
      const id = state.activeTabId
      return Boolean(id && state.tabs[id].runtime.loaded)
    })
    const firstTab = (await view()).activeTabId as string

    await pressKey(app, { keyCode: 'T', modifiers: ['meta'] })
    await waitFor(async () => (await view()).newTab.open === true)
    const panelVisible = await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0]
      const children = win.contentView.children as Electron.WebContentsView[]
      const found = children.find((child) => child.webContents && child.webContents.getURL().includes('/newtab/index.html'))
      return found ? found.getVisible() : false
    })
    expect(panelVisible).toBe(true)

    await pressKey(app, { keyCode: 'T', modifiers: ['meta'] })
    await waitFor(async () => (await view()).newTab.open === false)
    let state = await view()
    expect(Object.keys(state.tabs).length).toBe(1)
    expect(state.activeTabId).toBe(firstTab)

    await pressKey(app, { keyCode: 'T', modifiers: ['meta'] })
    await waitFor(async () => (await view()).newTab.open === true)
    await submitNewTabPanel(app, `${server.url}/page2`)
    await waitFor(async () => {
      const current = await view()
      const id = current.activeTabId
      if (!id || id === firstTab) {
        return false
      }
      return current.newTab.open === false && current.tabs[id].record.url.endsWith('/page2') && current.tabs[id].runtime.loaded
    })
    state = await view()
    expect(Object.keys(state.tabs).length).toBe(2)
    const newTabId = state.activeTabId as string
    const space = state.spaces.find((item) => item.id === state.activeSpaceId)
    expect(state.tabs[newTabId].record.profileId).toBe(space?.defaultProfileId)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('edit address: clicking the sidebar address field selects the current URL and Enter navigates the current tab', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page1` })
    await waitFor(async () => {
      const state = await view()
      const id = state.activeTabId
      return Boolean(id && state.tabs[id].runtime.loaded)
    })
    const tabId = (await view()).activeTabId as string

    await page.getByLabel('Address field').click()
    await waitFor(async () => {
      const state = await view()
      return state.newTab.open && state.newTab.mode === 'edit' && state.newTab.url.endsWith('/page1')
    })
    await waitFor(async () => {
      const snapshot = (await execInNewTab(
        app,
        `(() => {
          const input = document.querySelector('.new-tab-input')
          if (!input) return null
          return { value: input.value, start: input.selectionStart, end: input.selectionEnd }
        })()`
      )) as { value: string; start: number | null; end: number | null } | null
      return Boolean(snapshot && snapshot.value.endsWith('/page1') && snapshot.start === 0 && snapshot.end === snapshot.value.length)
    })
    const editSnapshot = await execInNewTab(
      app,
      `(() => document.querySelectorAll('.new-tab-profile-row').length)()`
    )
    expect(Number(editSnapshot)).toBe(0)

    await execInNewTab(
      app,
      `(() => {
        const input = document.querySelector('.new-tab-input')
        if (!input) return false
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
        setter.call(input, ${JSON.stringify(`${server.url}/page2`)})
        input.dispatchEvent(new Event('input', { bubbles: true }))
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
        return true
      })()`
    )
    await waitFor(async () => {
      const state = await view()
      return Boolean(
        state.newTab.open === false &&
          Object.keys(state.tabs).length === 1 &&
          state.activeTabId === tabId &&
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

test('new tab: an empty space opens the panel and Esc closes it without creating', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    await expect(page.getByLabel('Address field')).toHaveAttribute('placeholder', 'Press ⌘T to open a tab')
    await expect(page.locator('[data-testid="profile-chip"]')).toHaveCount(0)

    await page.getByLabel('Address field').click()
    await waitFor(async () => (await view()).newTab.open === true)
    await pressEscapeInNewTabPanel(app)
    await waitFor(async () => (await view()).newTab.open === false)
    expect(Object.keys((await view()).tabs).length).toBe(0)

    await pressKey(app, { keyCode: 'T', modifiers: ['meta'] })
    await waitFor(async () => (await view()).newTab.open === true)
    await submitNewTabPanel(app, `${server.url}/page1`)
    await waitFor(async () => {
      const state = await view()
      const id = state.activeTabId
      return Boolean(id && state.tabs[id].runtime.loaded && state.newTab.open === false)
    })

    await pressKey(app, { keyCode: 'W', modifiers: ['meta'] })
    await waitFor(async () => {
      const state = await view()
      return Object.keys(state.tabs).length === 0 && state.newTab.open === true
    })
    await pressEscapeInNewTabPanel(app)
    await waitFor(async () => (await view()).newTab.open === false)
    expect(Object.keys((await view()).tabs).length).toBe(0)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('new tab: the empty panel lists open tabs, switches with the keyboard and yields to typing', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    const created: string[] = []
    for (const pathName of ['/page1', '/page2', '/popup']) {
      await invokeFromPage(page, 'tabs.create', { url: `${server.url}${pathName}` })
      await waitFor(async () => {
        const state = await view()
        const id = state.activeTabId
        return Boolean(id && id !== created[created.length - 1] && state.tabs[id].record.url.endsWith(pathName) && state.tabs[id].runtime.loaded)
      })
      created.push((await view()).activeTabId as string)
    }
    const [, pageTwoTab, popupTab] = created

    await pressKey(app, { keyCode: 'T', modifiers: ['meta'] })
    await waitFor(async () => (await view()).newTab.open === true)
    await waitFor(async () => {
      const count = await execInNewTab(app, `(() => document.querySelectorAll('#new-tab-open-tabs .suggestion-row').length)()`)
      return Number(count) === 2
    })
    const label = await execInNewTab(app, `(() => document.querySelector('#new-tab-open-tabs-label')?.textContent ?? '')()`)
    expect(String(label)).toBe('Open tabs')
    const titles = await execInNewTab(
      app,
      `(() => Array.from(document.querySelectorAll('#new-tab-open-tabs .suggestion-title')).map((node) => node.textContent))()`
    )
    expect(titles).toEqual(['Page two', 'Page one'])
    const inputLabel = await execInNewTab(
      app,
      `(() => {
        const input = document.querySelector('.new-tab-input')
        if (!input) return null
        return { controls: input.getAttribute('aria-controls'), expanded: input.getAttribute('aria-expanded') }
      })()`
    )
    expect(inputLabel).toEqual({ controls: 'new-tab-open-tabs', expanded: 'true' })

    await execInNewTab(
      app,
      `(() => {
        const input = document.querySelector('.new-tab-input')
        if (!input) return false
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
        return true
      })()`
    )
    await waitFor(async () => {
      const selected = await execInNewTab(
        app,
        `(() => document.querySelector('#new-tab-open-tabs .suggestion-row[aria-selected="true"]')?.textContent ?? '')()`
      )
      return String(selected).includes('Page two')
    })
    await execInNewTab(
      app,
      `(() => {
        const input = document.querySelector('.new-tab-input')
        if (!input) return false
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
        return true
      })()`
    )
    await waitFor(async () => {
      const state = await view()
      return Boolean(
        state.activeTabId === pageTwoTab &&
          state.newTab.open === false &&
          Object.keys(state.tabs).length === 3 &&
          state.tabs[popupTab].runtime.loaded
      )
    })

    await pressKey(app, { keyCode: 'T', modifiers: ['meta'] })
    await waitFor(async () => (await view()).newTab.open === true)
    await waitFor(async () => {
      const count = await execInNewTab(app, `(() => document.querySelectorAll('#new-tab-open-tabs .suggestion-row').length)()`)
      return Number(count) === 2
    })
    await execInNewTab(
      app,
      `(() => {
        const input = document.querySelector('.new-tab-input')
        if (!input) return false
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
        setter.call(input, 'page')
        input.dispatchEvent(new Event('input', { bubbles: true }))
        return true
      })()`
    )
    await waitFor(async () => {
      const snapshot = await execInNewTab(
        app,
        `(() => ({
          openTabs: document.querySelectorAll('#new-tab-open-tabs .suggestion-row').length,
          suggestions: document.querySelectorAll('#new-tab-suggestions .suggestion-row').length
        }))()`
      )
      const state = snapshot as { openTabs: number; suggestions: number } | null
      return Boolean(state && state.openTabs === 0 && state.suggestions > 0)
    })

    await execInNewTab(
      app,
      `(() => {
        const input = document.querySelector('.new-tab-input')
        if (!input) return false
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
        setter.call(input, '')
        input.dispatchEvent(new Event('input', { bubbles: true }))
        return true
      })()`
    )
    await waitFor(async () => {
      const snapshot = await execInNewTab(
        app,
        `(() => ({
          openTabs: document.querySelectorAll('#new-tab-open-tabs .suggestion-row').length,
          selected: document.querySelectorAll('#new-tab-open-tabs .suggestion-row[aria-selected="true"]').length
        }))()`
      )
      const state = snapshot as { openTabs: number; selected: number } | null
      return Boolean(state && state.openTabs === 2 && state.selected === 0)
    })

    await pressEscapeInNewTabPanel(app)
    await waitFor(async () => (await view()).newTab.open === false)

    await pressKey(app, { keyCode: 'L', modifiers: ['meta'] })
    await waitFor(async () => {
      const state = await view()
      return state.newTab.open === true && state.newTab.mode === 'edit'
    })
    await execInNewTab(
      app,
      `(() => {
        const input = document.querySelector('.new-tab-input')
        if (!input) return false
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
        setter.call(input, '')
        input.dispatchEvent(new Event('input', { bubbles: true }))
        return true
      })()`
    )
    await waitFor(async () => {
      const snapshot = await execInNewTab(
        app,
        `(() => ({
          openTabs: document.querySelectorAll('#new-tab-open-tabs .suggestion-row').length,
          suggestions: document.querySelectorAll('#new-tab-suggestions .suggestion-row').length
        }))()`
      )
      const state = snapshot as { openTabs: number; suggestions: number } | null
      return Boolean(state && state.openTabs === 0 && state.suggestions === 0)
    })
    await pressEscapeInNewTabPanel(app)
    await waitFor(async () => (await view()).newTab.open === false)
    expect((await view()).activeTabId).toBe(pageTwoTab)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})
