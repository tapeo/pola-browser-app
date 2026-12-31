import { test, expect } from '@playwright/test'
import {
  cleanupUserData,
  execInNewTab,
  execInTab,
  invokeFromPage,
  launchApp,
  pressKey,
  waitFor
} from '../harness/app'
import { startServer } from '../harness/server'

type HarnessApp = import('@playwright/test').ElectronApplication

async function waitForFocusedNewTabInput(app: HarnessApp, expectedValue: string | null): Promise<void> {
  await waitFor(async () => {
    const valueCheck = expectedValue === null ? 'true' : `input.value === ${JSON.stringify(expectedValue)}`
    const ready = await execInNewTab(
      app,
      `(() => {
        const input = document.querySelector('.new-tab-input')
        if (!input || document.activeElement !== input) return false
        return ${valueCheck}
      })()`
    )
    return ready === true
  })
}

async function pressArrowDownAndWaitForSelection(app: HarnessApp): Promise<void> {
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
      `(() => document.querySelector('#new-tab-suggestions .suggestion-row[aria-selected="true"]')?.id ?? '')()`
    )
    return String(selected).length > 0
  })
}

async function pressEnterInNewTabInput(app: HarnessApp): Promise<void> {
  await execInNewTab(
    app,
    `(() => {
      const input = document.querySelector('.new-tab-input')
      if (!input) return false
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
      return true
    })()`
  )
}

test('new tab suggestions: sidebar address field opens edit mode and a visited page suggestion navigates the current tab', async () => {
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
    await execInTab(app, tabId, `location.href = ${JSON.stringify(`${server.url}/page2`)}`)
    await waitFor(async () => {
      const state = await view()
      const id = state.activeTabId
      return Boolean(id && state.tabs[id].record.url.endsWith('/page2') && state.tabs[id].runtime.loaded)
    })

    await page.getByLabel('Address field').click()
    await waitFor(async () => {
      const state = await view()
      return state.newTab.open === true && state.newTab.mode === 'edit'
    })
    await waitForFocusedNewTabInput(app, (await view()).newTab.url)
    await execInNewTab(
      app,
      `(() => {
        const input = document.querySelector('.new-tab-input')
        if (!input) return false
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
        setter.call(input, 'page one')
        input.dispatchEvent(new Event('input', { bubbles: true }))
        return true
      })()`
    )
    await waitFor(async () => {
      const count = await execInNewTab(
        app,
        `(() => document.querySelectorAll('#new-tab-suggestions .suggestion-row').length)()`
      )
      return Number(count) > 0
    })
    const suggestionsText = await execInNewTab(
      app,
      `(() => document.querySelector('#new-tab-suggestions')?.textContent ?? '')()`
    )
    expect(String(suggestionsText)).toContain('Page one')
    await pressArrowDownAndWaitForSelection(app)
    await pressEnterInNewTabInput(app)
    await waitFor(async () => {
      const state = await view()
      const id = state.activeTabId
      return Boolean(
        id &&
          id === tabId &&
          Object.keys(state.tabs).length === 1 &&
          state.tabs[id].record.url.endsWith('/page1') &&
          state.tabs[id].runtime.loaded &&
          state.newTab.open === false
      )
    })
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('new tab suggestions: typing grows the panel and Enter on a selected row opens it', async () => {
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
    await execInTab(app, tabId, `location.href = ${JSON.stringify(`${server.url}/page2`)}`)
    await waitFor(async () => {
      const state = await view()
      const id = state.activeTabId
      return Boolean(id && state.tabs[id].record.url.endsWith('/page2') && state.tabs[id].runtime.loaded)
    })

    await pressKey(app, { keyCode: 'T', modifiers: ['meta'] })
    await waitFor(async () => (await view()).newTab.open === true)
    await waitForFocusedNewTabInput(app, '')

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
      const count = await execInNewTab(
        app,
        `(() => document.querySelectorAll('#new-tab-suggestions .suggestion-row').length)()`
      )
      return Number(count) > 0
    })
    await waitFor(async () => {
      const height = await app.evaluate(({ BrowserWindow }) => {
        const window = BrowserWindow.getAllWindows().find((item) =>
          item.webContents.getURL().includes('/sidebar/index.html')
        )
        if (!window) {
          throw new Error('sidebar window not found')
        }
        const children = window.contentView.children as Electron.WebContentsView[]
        const found = children.find((child) => child.webContents && child.webContents.getURL().includes('/newtab/index.html'))
        return found ? found.getBounds().height : 0
      })
      return height > 168
    })
    await pressArrowDownAndWaitForSelection(app)
    await pressEnterInNewTabInput(app)
    await waitFor(async () => {
      const state = await view()
      return Object.keys(state.tabs).length === 2 && state.newTab.open === false
    })
    const state = await view()
    const activeId = state.activeTabId as string
    expect(state.tabs[activeId].record.url.startsWith(server.url)).toBe(true)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('saved tab suggestions: switching to an existing tab instead of opening a duplicate', async () => {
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
    await invokeFromPage(page, 'tabs.create', { url: `${server.url}/page2` })
    await waitFor(async () => {
      const state = await view()
      const id = state.activeTabId
      return Boolean(id && id !== firstTab && state.tabs[id].runtime.loaded)
    })

    await pressKey(app, { keyCode: 'T', modifiers: ['meta'] })
    await waitFor(async () => (await view()).newTab.open === true)
    await waitForFocusedNewTabInput(app, '')
    await execInNewTab(
      app,
      `(() => {
        const input = document.querySelector('.new-tab-input')
        if (!input) return false
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
        setter.call(input, 'page one')
        input.dispatchEvent(new Event('input', { bubbles: true }))
        return true
      })()`
    )
    await waitFor(async () => {
      const label = await execInNewTab(
        app,
        `(() => document.querySelector('#new-tab-suggestions .suggestion-row')?.getAttribute('aria-label') ?? '')()`
      )
      return String(label).includes('Switch to tab: Page one')
    })
    await pressArrowDownAndWaitForSelection(app)
    await pressEnterInNewTabInput(app)
    await waitFor(async () => (await view()).activeTabId === firstTab)
    const state = await view()
    expect(Object.keys(state.tabs).length).toBe(2)
    expect(state.tabs[firstTab].record.url.endsWith('/page1')).toBe(true)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('new tab suggestions: Tab fills the selected tab row and the next Enter opens a new tab', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    const created: string[] = []
    for (const pathName of ['/page1', '/page2']) {
      await invokeFromPage(page, 'tabs.create', { url: `${server.url}${pathName}` })
      await waitFor(async () => {
        const state = await view()
        const id = state.activeTabId
        return Boolean(
          id &&
            id !== created[created.length - 1] &&
            state.tabs[id].record.url.endsWith(pathName) &&
            state.tabs[id].runtime.loaded
        )
      })
      created.push((await view()).activeTabId as string)
    }
    const [firstTab, secondTab] = created

    await pressKey(app, { keyCode: 'T', modifiers: ['meta'] })
    await waitFor(async () => (await view()).newTab.open === true)
    await waitForFocusedNewTabInput(app, '')
    await execInNewTab(
      app,
      `(() => {
        const input = document.querySelector('.new-tab-input')
        if (!input) return false
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
        setter.call(input, 'page one')
        input.dispatchEvent(new Event('input', { bubbles: true }))
        return true
      })()`
    )
    await waitFor(async () => {
      const label = await execInNewTab(
        app,
        `(() => document.querySelector('#new-tab-suggestions .suggestion-row')?.getAttribute('aria-label') ?? '')()`
      )
      return String(label).includes('Switch to tab: Page one')
    })
    await pressArrowDownAndWaitForSelection(app)
    const firstUrl = (await view()).tabs[firstTab].record.url
    await execInNewTab(
      app,
      `(() => {
        const input = document.querySelector('.new-tab-input')
        if (!input) return false
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }))
        return true
      })()`
    )
    await waitFor(async () => {
      const snapshot = (await execInNewTab(
        app,
        `(() => {
          const input = document.querySelector('.new-tab-input')
          if (!input) return null
          return {
            value: input.value,
            selected: document.querySelectorAll('.suggestion-row[aria-selected="true"]').length
          }
        })()`
      )) as { value: string; selected: number } | null
      return Boolean(snapshot && snapshot.value === firstUrl && snapshot.selected === 0)
    })
    await execInNewTab(
      app,
      `(() => {
        const input = document.querySelector('.new-tab-input')
        if (!input) return false
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }))
        return true
      })()`
    )
    await waitFor(async () => {
      const state = await view()
      return Boolean(state.newTab.open === false && Object.keys(state.tabs).length === 3)
    })
    const state = await view()
    const activeId = state.activeTabId as string
    expect(activeId).not.toBe(firstTab)
    expect(activeId).not.toBe(secondTab)
    expect(state.tabs[activeId].record.url).toBe(firstUrl)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})
