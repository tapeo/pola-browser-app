import { test, type ElectronApplication, type Page } from '@playwright/test'
import { cleanupUserData, execInNewTab, execInTabDrop, invokeFromPage, launchApp, waitFor } from '../harness/app'
import { startServer } from '../harness/server'

function sourceSelector(tabId: string): string {
  return `[data-testid="essential-tile"][data-tab-id="${tabId}"], [data-testid="tab-row"][data-line-id="${tabId}"]`
}

async function dragStart(page: Page, tabId: string): Promise<void> {
  await page.locator(sourceSelector(tabId)).first().waitFor({ state: 'attached' })
  await page.evaluate((selector) => {
    const source = document.querySelector(selector)
    if (!source) {
      throw new Error('Missing drag source ' + selector)
    }
    const data = new DataTransfer()
    source.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: data }))
  }, sourceSelector(tabId))
}

async function dragEnd(page: Page, tabId: string): Promise<void> {
  await page.evaluate((selector) => {
    const source = document.querySelector(selector)
    if (!source) {
      throw new Error('Missing drag source ' + selector)
    }
    const data = new DataTransfer()
    source.dispatchEvent(new DragEvent('dragend', { bubbles: true, cancelable: true, dataTransfer: data }))
  }, sourceSelector(tabId))
}

async function waitForZone(
  app: ElectronApplication,
  zone: 'main' | 'panel',
  panelMode?: 'open' | 'closed'
): Promise<void> {
  await waitFor(async () => {
    const selector = `[data-testid="tab-drop-${zone}"]`
    if (panelMode) {
      const script = `(() => {
        const zone = document.querySelector(${JSON.stringify(selector)})
        if (!zone) return false
        return zone.getAttribute('data-panel-mode') === ${JSON.stringify(panelMode)}
      })()`
      return (await execInTabDrop(app, script)) === true
    }
    const script = `Boolean(document.querySelector(${JSON.stringify(selector)}))`
    return (await execInTabDrop(app, script)) === true
  })
}

async function dropOnZone(app: ElectronApplication, zone: 'main' | 'panel'): Promise<void> {
  await execInTabDrop(
    app,
    `(() => {
      const target = document.querySelector('[data-testid="tab-drop-${zone}"]')
      if (!target) {
        throw new Error('Missing drop zone: ${zone}')
      }
      const data = new DataTransfer()
      target.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: data }))
      target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: data }))
      return true
    })()`
  )
}

test('tab drag and drop: sidebar tabs open in the main view or in the side panel', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { app, page, view } = launched
    const createLoaded = async (path: string): Promise<string> => {
      const created = await invokeFromPage(page, 'tabs.create', { url: `${server.url}${path}` })
      const tabId = (created as { ok: boolean; result: string }).result
      await waitFor(async () => {
        const current = await view()
        return current.activeTabId === tabId && current.tabs[tabId]?.runtime.loaded === true
      })
      return tabId
    }
    const first = await createLoaded('/page1')
    const second = await createLoaded('/page2')

    await page.locator(`[data-testid="tab-row"][data-line-id="${first}"]`).dispatchEvent('pointerdown')
    await waitFor(async () => (await execInTabDrop(app, `Boolean(document.getElementById('root'))`)) === true)

    await invokeFromPage(page, 'sidePanel.open')
    await waitFor(async () => (await view()).panel.open === true)

    await dragStart(page, first)
    await waitForZone(app, 'panel', 'open')
    await dropOnZone(app, 'panel')
    await waitFor(async () => {
      const current = await view()
      return current.panelTabId === first && current.activeTabId === second
    })

    await dragStart(page, first)
    await waitForZone(app, 'main')
    await dropOnZone(app, 'main')
    await waitFor(async () => {
      const current = await view()
      return current.activeTabId === first && current.panelTabId === null
    })

    await dragStart(page, second)
    await waitForZone(app, 'panel', 'open')
    await dragEnd(page, second)
    await waitFor(async () => {
      const present = await execInTabDrop(app, `Boolean(document.querySelector('[data-testid="tab-drop-panel"]'))`)
      return present === false
    })

    await invokeFromPage(page, 'sidePanel.close')
    await waitFor(async () => (await view()).panel.open === false)
    await dragStart(page, second)
    await waitForZone(app, 'panel', 'closed')
    await dropOnZone(app, 'panel')
    await waitFor(async () => {
      const current = await view()
      return current.panel.open === true && current.panelTabId === second
    })

    await invokeFromPage(page, 'sidePanel.close')
    await waitFor(async () => (await view()).panel.open === false)
    await dragStart(page, first)
    await waitForZone(app, 'panel', 'closed')
    await dropOnZone(app, 'panel')
    await waitFor(async () => {
      const current = await view()
      return current.panel.open === true && current.panelTabId === first
    })
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('tab drag and drop: the docked tab receives focus while the side panel opens', { tag: '@window' }, async () => {
  const server = await startServer()
  const launched = await launchApp({ motion: true })
  try {
    const { app, page, view } = launched
    const createLoaded = async (path: string): Promise<string> => {
      const created = await invokeFromPage(page, 'tabs.create', { url: `${server.url}${path}` })
      const tabId = (created as { ok: boolean; result: string }).result
      await waitFor(async () => {
        const current = await view()
        return current.activeTabId === tabId && current.tabs[tabId]?.runtime.loaded === true
      })
      return tabId
    }
    await createLoaded('/page1')
    const second = await createLoaded('/page2')

    await invokeFromPage(page, 'sidePanel.close')
    await waitFor(async () => (await view()).panel.open === false)

    await dragStart(page, second)
    await waitForZone(app, 'panel', 'closed')
    await dropOnZone(app, 'panel')
    await waitFor(async () => {
      const current = await view()
      return current.panel.open === true && current.panelTabId === second
    })

    await waitFor(async () => {
      const focused = (await app.evaluate((electronModule, tabId) => {
        const current = electronModule.webContents.getFocusedWebContents()
        const hook = (globalThis as Record<string, unknown>).__polaE2E as {
          getTabManager: () => { getWebContents: (id: string) => Electron.WebContents | null }
        }
        const contents = hook.getTabManager().getWebContents(tabId)
        return Boolean(current && contents && !contents.isDestroyed() && current.id === contents.id)
      }, second)) as boolean
      return focused
    })
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('tab drag and drop: rows in the new tab panel open in the side panel or main view', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { app, page, view } = launched
    const createLoaded = async (path: string): Promise<string> => {
      const created = await invokeFromPage(page, 'tabs.create', { url: `${server.url}${path}` })
      const tabId = (created as { ok: boolean; result: string }).result
      await waitFor(async () => {
        const current = await view()
        return current.activeTabId === tabId && current.tabs[tabId]?.runtime.loaded === true
      })
      return tabId
    }
    const first = await createLoaded('/page1')
    await createLoaded('/page2')

    const waitForNewTabRow = async () => {
      await waitFor(async () => {
        const ready = await execInNewTab(
          app,
          `(() => {
            const row = document.querySelector('.new-tab-open-tabs .suggestion-row[data-tab-id=${JSON.stringify(first)}]')
            return Boolean(row && row.getAttribute('draggable') === 'true')
          })()`
        )
        return ready === true
      })
    }
    const dragFromNewTab = async () => {
      await execInNewTab(
        app,
        `(() => {
          const row = document.querySelector('.new-tab-open-tabs .suggestion-row[data-tab-id=${JSON.stringify(first)}]')
          if (!row) {
            throw new Error('Missing new tab drag source')
          }
          const data = new DataTransfer()
          row.dispatchEvent(new DragEvent('dragstart', { bubbles: true, cancelable: true, dataTransfer: data }))
          return true
        })()`
      )
    }

    await invokeFromPage(page, 'tabs.new')
    await waitFor(async () => (await view()).newTab.open === true)
    await waitForNewTabRow()
    await dragFromNewTab()
    await waitForZone(app, 'panel', 'closed')
    await dropOnZone(app, 'panel')
    await waitFor(async () => {
      const current = await view()
      return current.panel.open === true && current.panelTabId === first && current.newTab.open === false
    })

    await invokeFromPage(page, 'tabs.new')
    await waitFor(async () => (await view()).newTab.open === true)
    await waitForNewTabRow()
    await dragFromNewTab()
    await waitForZone(app, 'main')
    await dropOnZone(app, 'main')
    await waitFor(async () => {
      const current = await view()
      return current.activeTabId === first && current.panelTabId === null && current.newTab.open === false
    })
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})
