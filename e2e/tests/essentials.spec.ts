import { test, expect, type Page } from '@playwright/test'
import { cleanupUserData, execInTab, invokeFromPage, launchApp, waitFor } from '../harness/app'
import { startServer } from '../harness/server'

function sourceSelector(tabId: string): string {
  return `[data-testid="essential-tile"][data-tab-id="${tabId}"], [data-testid="tab-row"][data-line-id="${tabId}"]`
}

async function createdTab(page: Page, url: string): Promise<string> {
  const created = await invokeFromPage(page, 'tabs.create', { url })
  return (created as { ok: boolean; result: string }).result
}

async function dragStart(page: Page, tabId: string): Promise<void> {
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
      return
    }
    const data = new DataTransfer()
    source.dispatchEvent(new DragEvent('dragend', { bubbles: true, cancelable: true, dataTransfer: data }))
  }, sourceSelector(tabId))
}

async function tileDragEvent(page: Page, targetId: string, ratioX: number, type: 'dragover' | 'drop'): Promise<void> {
  await page.evaluate(
    (payload: { targetId: string; ratioX: number; type: string }) => {
      const tile = document.querySelector(`[data-testid="essential-tile"][data-tab-id="${payload.targetId}"]`)
      if (!tile) {
        throw new Error('Missing tile ' + payload.targetId)
      }
      const rect = tile.getBoundingClientRect()
      tile.dispatchEvent(
        new DragEvent(payload.type, {
          bubbles: true,
          cancelable: true,
          dataTransfer: new DataTransfer(),
          clientX: rect.left + rect.width * payload.ratioX,
          clientY: rect.top + rect.height / 2
        })
      )
    },
    { targetId, ratioX, type }
  )
}

async function pinnedSectionEvent(page: Page, type: 'dragover' | 'drop'): Promise<void> {
  await page.evaluate(
    (eventType: string) => {
      const section = document.querySelector('.pinned-section')
      if (!section) {
        throw new Error('Missing pinned section')
      }
      const row = section.querySelector('[data-testid="tab-row"]')
      let x = 0
      let y = 0
      if (row) {
        const rect = row.getBoundingClientRect()
        x = rect.left + rect.width / 2
        y = rect.top + rect.height / 2
      }
      section.dispatchEvent(
        new DragEvent(eventType, {
          bubbles: true,
          cancelable: true,
          dataTransfer: new DataTransfer(),
          clientX: x,
          clientY: y
        })
      )
    },
    type
  )
}

async function regularListEvent(page: Page, type: 'dragover' | 'drop'): Promise<void> {
  await page.evaluate((eventType: string) => {
    const list = document.querySelector('.regular-list')
    if (!list) {
      throw new Error('Missing regular list')
    }
    list.dispatchEvent(
      new DragEvent(eventType, {
        bubbles: true,
        cancelable: true,
        dataTransfer: new DataTransfer()
      })
    )
  }, type)
}

test('essentials: single row of story circles, fixed above the scrolling list, scrolls horizontally', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view } = launched
    const ids: string[] = []
    for (let index = 0; index < 5; index += 1) {
      const id = await createdTab(page, `${server.url}/page1?tile=${index}`)
      ids.push(id)
    }
    for (const id of ids) {
      await invokeFromPage(page, 'tabs.makeEssential', { tabId: id })
    }
    await waitFor(async () => {
      const current = await view()
      return ids.every((id) => current.placements[id]?.kind === 'essential')
    })
    await waitFor(async () => (await page.locator('[data-testid="essential-tile"]').count()) === 5)
    const tiles = page.locator('[data-testid="essential-tile"]')
    const boxes = await Promise.all([0, 1, 2, 3, 4].map(async (index) => tiles.nth(index).boundingBox()))
    expect(boxes[0]).not.toBeNull()
    for (const box of boxes) {
      expect(box).not.toBeNull()
      if (box && boxes[0]) {
        expect(Math.abs(box.width - 40)).toBeLessThan(1)
        expect(Math.abs(box.height - 40)).toBeLessThan(1)
        expect(Math.abs(box.y - boxes[0].y)).toBeLessThan(1)
      }
    }
    const strip = page.locator('[data-testid="essentials"]')
    await waitFor(async () => (await strip.getAttribute('data-overflow-right')) === null)
    expect(await page.locator('.sidebar-scroll [data-testid="essential-tile"]').count()).toBe(0)
    expect(
      await page.locator('[data-testid="essentials"]').evaluate((element) => element.closest('.sidebar-scroll') === null)
    ).toBe(true)

    for (let index = 0; index < 8; index += 1) {
      await createdTab(page, `${server.url}/page1?regular=${index}`)
    }
    await waitFor(async () => (await page.locator('.regular-list [data-testid="tab-row"]').count()) === 8)
    const tile = page.locator('[data-testid="essential-tile"]').first()
    const before = await tile.boundingBox()
    await page.locator('.sidebar-scroll').evaluate((element) => {
      element.scrollTop = element.scrollHeight
    })
    const after = await tile.boundingBox()
    expect(before).not.toBeNull()
    expect(after).not.toBeNull()
    if (before && after) {
      expect(Math.abs(before.y - after.y)).toBeLessThan(1)
    }

    await invokeFromPage(page, 'shell.setSidebarWidth', { width: 200 })
    await waitFor(async () => (await view()).settings.sidebarWidth === 200)
    await waitFor(async () => (await strip.getAttribute('data-overflow-right')) !== null)
    expect(await strip.getAttribute('data-overflow-left')).toBeNull()

    await strip.evaluate((element) => {
      element.scrollLeft = element.scrollWidth
    })
    await waitFor(async () => (await strip.getAttribute('data-overflow-left')) !== null)
    await waitFor(async () => (await strip.getAttribute('data-overflow-right')) === null)
    await strip.evaluate((element) => {
      element.scrollLeft = 0
    })
    await waitFor(async () => (await strip.getAttribute('data-overflow-right')) !== null)

    const focusedId = async (): Promise<string | null> =>
      page.evaluate(() => document.activeElement?.getAttribute('data-tab-id') ?? null)
    await tiles.nth(0).focus()
    await page.keyboard.press('ArrowRight')
    await waitFor(async () => (await focusedId()) === ids[1])
    await page.keyboard.press('ArrowLeft')
    await waitFor(async () => (await focusedId()) === ids[0])
    await page.keyboard.press('End')
    await waitFor(async () => (await focusedId()) === ids[4])
    await page.keyboard.press('Home')
    await waitFor(async () => (await focusedId()) === ids[0])
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('essentials: drag between regular list, grid and pinned section, with drop cursor and dropzone', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view } = launched
    const spaceId = (await view()).activeSpaceId
    const tabA = await createdTab(page, `${server.url}/page1?a`)
    const tabB = await createdTab(page, `${server.url}/page1?b`)
    const tabC = await createdTab(page, `${server.url}/page1?c`)
    await invokeFromPage(page, 'tabs.pinToggle', { tabId: tabC })
    await waitFor(async () => (await view()).placements[tabC]?.kind === 'pinned')
    await invokeFromPage(page, 'tabs.makeEssential', { tabId: tabA })
    await waitFor(async () => (await view()).placements[tabA]?.kind === 'essential')
    await waitFor(async () => (await page.locator('[data-testid="essential-tile"]').count()) === 1)

    await dragStart(page, tabB)
    await tileDragEvent(page, tabA, 0.9, 'dragover')
    await waitFor(async () => (await page.locator('.essential-tile.drop-after').count()) === 1)
    await tileDragEvent(page, tabA, 0.9, 'drop')
    await dragEnd(page, tabB)
    await waitFor(async () => {
      const current = await view()
      return current.placements[tabB]?.kind === 'essential' && current.placements[tabB]?.order === 1
    })
    expect((await view()).placements[tabA]?.order).toBe(0)
    await waitFor(async () => (await page.locator('[data-testid="essential-tile"]').count()) === 2)

    await dragStart(page, tabA)
    await tileDragEvent(page, tabB, 0.9, 'dragover')
    await waitFor(async () => (await page.locator('.essential-tile.drop-after').count()) === 1)
    await tileDragEvent(page, tabB, 0.9, 'drop')
    await dragEnd(page, tabA)
    await waitFor(async () => {
      const current = await view()
      return current.placements[tabB]?.order === 0 && current.placements[tabA]?.order === 1
    })

    await dragStart(page, tabA)
    await pinnedSectionEvent(page, 'dragover')
    await waitFor(async () => (await page.locator('.pinned-section .drop-before, .pinned-section .drop-after').count()) > 0)
    await pinnedSectionEvent(page, 'drop')
    await dragEnd(page, tabA)
    await waitFor(async () => {
      const current = await view()
      return current.placements[tabA]?.kind === 'pinned' && current.placements[tabA]?.spaceId === spaceId
    })

    await dragStart(page, tabB)
    await regularListEvent(page, 'dragover')
    await waitFor(async () => (await page.locator('.regular-list.drop-section').count()) === 1)
    await regularListEvent(page, 'drop')
    await dragEnd(page, tabB)
    await waitFor(async () => {
      const current = await view()
      return current.placements[tabB]?.kind === 'regular' && current.placements[tabB]?.spaceId === spaceId
    })

    await dragStart(page, tabB)
    await waitFor(async () => (await page.locator('[data-testid="essentials-dropzone"]').count()) === 1)
    await expect(page.locator('[data-testid="essentials-dropzone"]')).toHaveText('Drop to add to essentials')
    await dragEnd(page, tabB)
    await waitFor(async () => (await page.locator('[data-testid="essentials-dropzone"]').count()) === 0)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})

test('essentials: active tab per space, middle-click unload, pinned URL and pin to space', async () => {
  const server = await startServer()
  const launched = await launchApp()
  try {
    const { page, view, app } = launched
    const spaceA = (await view()).activeSpaceId
    const essential = await createdTab(page, `${server.url}/page1?essential`)
    await invokeFromPage(page, 'tabs.makeEssential', { tabId: essential })
    await waitFor(async () => {
      const current = await view()
      return (
        current.placements[essential]?.kind === 'essential' &&
        current.activeTabId === essential &&
        current.tabs[essential].runtime.loaded
      )
    })

    await invokeFromPage(page, 'spaces.create', { name: 'Work' })
    await waitFor(async () => (await view()).spaces.length === 2)
    const spaceB = (await view()).spaces.find((space) => space.name === 'Work')?.id
    if (!spaceB) {
      throw new Error('Missing Work space')
    }
    await waitFor(async () => (await view()).activeSpaceId === spaceB)
    const tabB = await createdTab(page, `${server.url}/page2`)
    await waitFor(async () => {
      const current = await view()
      return current.activeTabId === tabB && current.activeTabIdBySpace[spaceB] === tabB
    })

    await invokeFromPage(page, 'spaces.activate', { spaceId: spaceA })
    await waitFor(async () => {
      const current = await view()
      return current.activeSpaceId === spaceA && current.activeTabId === essential
    })
    await invokeFromPage(page, 'spaces.activate', { spaceId: spaceB })
    await waitFor(async () => {
      const current = await view()
      return current.activeSpaceId === spaceB && current.activeTabId === tabB
    })
    await invokeFromPage(page, 'spaces.activate', { spaceId: spaceA })
    await waitFor(async () => {
      const current = await view()
      return current.activeSpaceId === spaceA && current.activeTabId === essential
    })

    await execInTab(app, essential, "document.getElementById('next').click()")
    await waitFor(async () => (await view()).tabs[essential].record.url.endsWith('/page2'))
    const setEssential = await invokeFromPage(page, 'tabs.setPinnedUrl', { tabId: essential })
    expect((setEssential as { ok: boolean }).ok).toBe(true)
    await waitFor(async () => (await view()).tabs[essential].record.pinnedUrl.endsWith('/page2'))

    await page.locator(`[data-testid="essential-tile"][data-tab-id="${essential}"]`).evaluate((element) => {
      element.dispatchEvent(new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 1 }))
    })
    await waitFor(async () => !(await view()).tabs[essential].runtime.loaded)

    await invokeFromPage(page, 'spaces.activate', { spaceId: spaceB })
    await waitFor(async () => (await view()).activeSpaceId === spaceB)
    await invokeFromPage(page, 'tabs.pinToggle', { tabId: tabB })
    await waitFor(async () => (await view()).placements[tabB]?.kind === 'pinned')
    await execInTab(app, tabB, "document.getElementById('back').click()")
    await waitFor(async () => (await view()).tabs[tabB].record.url.endsWith('/page1'))
    const setPinned = await invokeFromPage(page, 'tabs.setPinnedUrl', { tabId: tabB })
    expect((setPinned as { ok: boolean }).ok).toBe(true)
    await waitFor(async () => (await view()).tabs[tabB].record.pinnedUrl.endsWith('/page1'))

    const pinnedEssential = await invokeFromPage(page, 'tabs.pinToSpace', { tabId: essential })
    expect((pinnedEssential as { ok: boolean; result: boolean }).ok).toBe(true)
    expect((pinnedEssential as { ok: boolean; result: boolean }).result).toBe(true)
    await waitFor(async () => {
      const current = await view()
      return current.placements[essential]?.kind === 'pinned' && current.placements[essential]?.spaceId === spaceB
    })
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
    await server.close()
  }
})
