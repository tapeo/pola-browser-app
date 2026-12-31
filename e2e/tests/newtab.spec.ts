import { test, expect } from '@playwright/test'
import {
  cleanupUserData,
  execInNewTab,
  invokeFromPage,
  launchApp,
  pressEscapeInNewTabPanel,
  pressKey,
  submitNewTabPanel,
  waitFor,
  type LaunchedApp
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
      const win = BrowserWindow.getAllWindows().find((item) =>
        item.webContents.getURL().includes('/sidebar/index.html')
      )
      if (!win) {
        throw new Error('sidebar window not found')
      }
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
    expect(String(label)).toBe('Sidebar')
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

/** Opens the panel once and closes it, so the next opening finds it loaded. */
async function loadNewTabPanel(launched: LaunchedApp, url: string): Promise<void> {
  const { page, view, app } = launched
  await invokeFromPage(page, 'tabs.create', { url })
  await waitFor(async () => {
    const state = await view()
    const id = state.activeTabId
    return Boolean(id && state.tabs[id].runtime.loaded)
  })
  await pressKey(app, { keyCode: 'T', modifiers: ['meta'] })
  await waitFor(async () => (await view()).newTab.open === true)
  await waitFor(async () => (await execInNewTab(app, `Boolean(document.querySelector('.new-tab-panel.is-open'))`)) === true)
  await pressKey(app, { keyCode: 'T', modifiers: ['meta'] })
  await waitFor(async () => (await execInNewTab(app, `Boolean(document.querySelector('.new-tab-panel.is-open'))`)) === false)
}

test('new tab: Enter sent as soon as the panel appears opens the tab', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { view, app } = launched
    await loadNewTabPanel(launched, `${server.url}/page1`)
    await execInNewTab(
      app,
      `(() => {
        const observer = new MutationObserver(() => {
          if (!document.querySelector('.new-tab-panel.is-open')) return
          observer.disconnect()
          const input = document.querySelector('.new-tab-input')
          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set
          setter.call(input, ${JSON.stringify(`${server.url}/page2`)})
          input.dispatchEvent(new Event('input', { bubbles: true }))
          input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
        })
        observer.observe(document.body, { subtree: true, childList: true, attributes: true })
        return true
      })()`
    )
    await pressKey(app, { keyCode: 'T', modifiers: ['meta'] })
    await waitFor(async () => Object.values((await view()).tabs).some((tab) => tab.record.url.endsWith('/page2')))
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('new tab: text typed as soon as the panel opens is kept', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { app } = launched
    await loadNewTabPanel(launched, `${server.url}/page1`)
    // Keys and typing go out in one call: a round trip between them would hide the gap.
    await app.evaluate(async (electronModule, text: string) => {
      const hook = (globalThis as Record<string, unknown>).__polaE2E as { getView: () => { newTab: { open: boolean } } }
      const target =
        electronModule.webContents.getFocusedWebContents() ??
        electronModule.BrowserWindow.getAllWindows().find((item) =>
          item.webContents.getURL().includes('/sidebar/index.html')
        )?.webContents
      if (!target) {
        throw new Error('sidebar window not found')
      }
      target.sendInputEvent({ type: 'keyDown', keyCode: 'T', modifiers: ['meta'] })
      target.sendInputEvent({ type: 'keyUp', keyCode: 'T', modifiers: ['meta'] })
      const deadline = Date.now() + 5000
      while (!hook.getView().newTab.open) {
        if (Date.now() > deadline) {
          throw new Error('new tab panel did not open')
        }
        await new Promise((resolve) => setTimeout(resolve, 1))
      }
      const panel = electronModule.webContents.getAllWebContents().find((contents) => contents.getURL().includes('/newtab/index.html'))
      for (const keyCode of text) {
        panel?.sendInputEvent({ type: 'keyDown', keyCode })
        panel?.sendInputEvent({ type: 'char', keyCode })
        panel?.sendInputEvent({ type: 'keyUp', keyCode })
        // Spreads the keys over the frame in which the panel appears, as quick typing does.
        await new Promise((resolve) => setTimeout(resolve, 10))
      }
    }, 'hello')
    await waitFor(async () => (await execInNewTab(app, `document.querySelector('.new-tab-input').value`)) === 'hello', 5000)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('new tab: Tab fills the selected open tab into the field and keeps the focus there', async () => {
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
    const [firstTab] = created
    const firstUrl = (await view()).tabs[firstTab].record.url

    await pressKey(app, { keyCode: 'T', modifiers: ['meta'] })
    await waitFor(async () => (await view()).newTab.open === true)
    await waitFor(async () => {
      const count = await execInNewTab(
        app,
        `(() => {
          const input = document.querySelector('.new-tab-input')
          if (!input || document.activeElement !== input || input.value !== '') return 0
          return document.querySelectorAll('#new-tab-open-tabs .suggestion-row').length
        })()`
      )
      return Number(count) === 1
    })

    const unblocked = await execInNewTab(
      app,
      `(() => {
        const input = document.querySelector('.new-tab-input')
        if (!input) return null
        const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
        input.dispatchEvent(event)
        return event.defaultPrevented
      })()`
    )
    expect(unblocked).toBe(false)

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
      return String(selected).includes('Page one')
    })

    const prevented = await execInNewTab(
      app,
      `(() => {
        const input = document.querySelector('.new-tab-input')
        if (!input) return null
        const event = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true })
        input.dispatchEvent(event)
        return event.defaultPrevented
      })()`
    )
    expect(prevented).toBe(true)
    await waitFor(async () => {
      const snapshot = (await execInNewTab(
        app,
        `(() => {
          const input = document.querySelector('.new-tab-input')
          if (!input) return null
          return {
            value: input.value,
            focused: document.activeElement === input,
            caret: input.selectionStart,
            selected: document.querySelectorAll('.suggestion-row[aria-selected="true"]').length
          }
        })()`
      )) as { value: string; focused: boolean; caret: number | null; selected: number } | null
      return Boolean(
        snapshot &&
          snapshot.value === firstUrl &&
          snapshot.focused &&
          snapshot.caret === snapshot.value.length &&
          snapshot.selected === 0
      )
    })
    expect((await view()).newTab.open).toBe(true)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})
