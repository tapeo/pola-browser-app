import { expect, test, type Page } from '@playwright/test'
import { cleanupUserData, invokeFromPage, launchApp, waitFor, type LaunchedApp } from '../harness/app'

interface WheelStep {
  deltaX?: number
  deltaY?: number
  deltaMode?: number
  wheelDeltaX?: number
  wheelDeltaY?: number
  shiftKey?: boolean
}

async function withApp(run: (launched: LaunchedApp) => Promise<void>): Promise<void> {
  const launched = await launchApp()
  try {
    await run(launched)
  } finally {
    await launched.app.close()
    await cleanupUserData(launched.userDataDir)
  }
}

async function wheel(page: Page, selector: string, steps: WheelStep[], intervalMs: number): Promise<boolean[]> {
  return page.evaluate(
    async (payload: { selector: string; steps: WheelStep[]; intervalMs: number }) => {
      const target = document.querySelector(payload.selector)
      if (!target) {
        throw new Error('Missing wheel target ' + payload.selector)
      }
      const results: boolean[] = []
      for (const step of payload.steps) {
        const deltaX = step.deltaX ?? 0
        const event = new WheelEvent('wheel', {
          deltaX,
          deltaY: step.deltaY ?? 0,
          deltaMode: step.deltaMode ?? 0,
          shiftKey: step.shiftKey === true,
          bubbles: true,
          cancelable: true
        })
        const wheelDeltaX = step.wheelDeltaX ?? deltaX * 3 + 1.5
        Object.defineProperty(event, 'wheelDeltaX', { value: wheelDeltaX })
        if (step.wheelDeltaY !== undefined) {
          Object.defineProperty(event, 'wheelDeltaY', { value: step.wheelDeltaY })
        }
        results.push(target.dispatchEvent(event))
        if (payload.intervalMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, payload.intervalMs))
        }
      }
      return results
    },
    { selector, steps, intervalMs }
  )
}

function dragSteps(deltaX: number, count: number): WheelStep[] {
  const steps: WheelStep[] = []
  for (let index = 0; index < count; index += 1) {
    steps.push({ deltaX })
  }
  return steps
}

const LIST_TARGET = '.space-pane:not([inert]) .sidebar-scroll'

async function addSpaces(launched: LaunchedApp, names: string[]): Promise<void> {
  for (const name of names) {
    await invokeFromPage(launched.page, 'spaces.create', { name, activate: false })
  }
  await waitFor(async () => (await launched.view()).spaces.length === names.length + 1)
  await waitFor(async () => (await launched.page.locator('.space-button').count()) === names.length + 1)
}

async function activeSpaceId(launched: LaunchedApp): Promise<string> {
  return (await launched.view()).activeSpaceId
}

async function waitForActiveSpaceLabel(page: Page, name: string): Promise<void> {
  await waitFor(async () => (await page.locator('.space-button.active').getAttribute('aria-label')) === name)
}

test('space swipe: a horizontal drag slides to the next space, back, and returns on a short drag', async () => {
  await withApp(async (launched) => {
    const { page, view } = launched
    await addSpaces(launched, ['Two', 'Three'])
    const spaces = (await view()).spaces
    expect(await activeSpaceId(launched)).toBe(spaces[0].id)
    await expect(page.locator('.sidebar-scroll')).toHaveCount(1)

    const held = await wheel(page, LIST_TARGET, [{ deltaX: 20 }], 0)
    expect(held).toEqual([false])
    await waitFor(async () => (await page.locator('.space-pane').count()) === 2)
    await expect(page.locator('.sidebar-scroll')).toHaveCount(2)
    await page.waitForTimeout(450)
    await waitFor(async () => (await page.locator('.space-pane').count()) === 1)
    expect(await activeSpaceId(launched)).toBe(spaces[0].id)

    const forward = await wheel(page, LIST_TARGET, dragSteps(25, 10), 8)
    expect(forward.every((result) => result === false)).toBe(true)
    await waitFor(async () => (await activeSpaceId(launched)) === spaces[1].id)
    await waitFor(async () => (await page.locator('.space-pane').count()) === 1)
    expect(await page.locator('.sidebar-scroll').count()).toBe(1)

    const backward = await wheel(page, LIST_TARGET, dragSteps(-25, 10), 8)
    expect(backward.every((result) => result === false)).toBe(true)
    await waitFor(async () => (await activeSpaceId(launched)) === spaces[0].id)
    await waitFor(async () => (await page.locator('.space-pane').count()) === 1)
    expect(await page.locator('.sidebar-scroll').count()).toBe(1)
  })
})

test('space swipe: the first space resists a backward drag and settles back', async () => {
  await withApp(async (launched) => {
    const { page, view } = launched
    await addSpaces(launched, ['Two'])
    const spaces = (await view()).spaces
    const results = await wheel(page, LIST_TARGET, dragSteps(-30, 5), 10)
    expect(results.every((result) => result === false)).toBe(true)
    await page.waitForTimeout(400)
    expect(await activeSpaceId(launched)).toBe(spaces[0].id)
    await expect(page.locator('.space-pane')).toHaveCount(1)
    const transform = await page.locator('.space-pane').first().evaluate((element) => (element as HTMLElement).style.transform)
    expect(transform).toBe('')
  })
})

test('space swipe: vertical wheel travel does not switch or get cancelled', async () => {
  await withApp(async (launched) => {
    const { page, view } = launched
    await addSpaces(launched, ['Two'])
    const spaces = (await view()).spaces
    const results = await wheel(
      page,
      LIST_TARGET,
      [
        { deltaX: 1, deltaY: 20 },
        { deltaX: 1, deltaY: 24 },
        { deltaX: 0, deltaY: 18 }
      ],
      10
    )
    expect(results.every((result) => result === true)).toBe(true)
    await page.waitForTimeout(250)
    expect(await activeSpaceId(launched)).toBe(spaces[0].id)
    await expect(page.locator('.space-pane')).toHaveCount(1)
  })
})

test('space swipe: a fast double swipe does not bounce back and stops at the last space', async () => {
  await withApp(async (launched) => {
    const { page, view } = launched
    await addSpaces(launched, ['Two', 'Three'])
    const spaces = (await view()).spaces

    await wheel(page, LIST_TARGET, dragSteps(25, 10), 8)
    await waitFor(async () => (await activeSpaceId(launched)) === spaces[1].id)
    await waitForActiveSpaceLabel(page, 'Two')
    await wheel(page, LIST_TARGET, dragSteps(25, 10), 8)
    await waitFor(async () => (await activeSpaceId(launched)) === spaces[2].id)
    await waitFor(async () => (await page.locator('.space-pane').count()) === 1)

    const forward = await wheel(page, LIST_TARGET, dragSteps(25, 12), 8)
    expect(forward.every((result) => result === false)).toBe(true)
    await page.waitForTimeout(400)
    expect(await activeSpaceId(launched)).toBe(spaces[2].id)
    await expect(page.locator('.space-pane')).toHaveCount(1)
  })
})

test('space swipe: reduced motion switches once per gesture', async () => {
  await withApp(async (launched) => {
    const { page, view } = launched
    await addSpaces(launched, ['Two', 'Three'])
    const spaces = (await view()).spaces
    await page.emulateMedia({ reducedMotion: 'reduce' })

    await wheel(page, LIST_TARGET, [{ deltaX: 50 }, { deltaX: 50 }], 0)
    await waitFor(async () => (await activeSpaceId(launched)) === spaces[1].id)
    await page.waitForTimeout(250)
    expect(await activeSpaceId(launched)).toBe(spaces[1].id)

    await wheel(page, LIST_TARGET, [{ deltaX: 50 }], 0)
    await waitFor(async () => (await activeSpaceId(launched)) === spaces[2].id)
    await expect(page.locator('.space-pane')).toHaveCount(1)
  })
})

test('space swipe: wheel clicks animate one space and ignore extra clicks until the animation ends', async () => {
  await withApp(async (launched) => {
    const { page, view } = launched
    await addSpaces(launched, ['Two', 'Three'])
    const spaces = (await view()).spaces

    const first = await wheel(page, LIST_TARGET, [{ deltaX: 40, wheelDeltaX: 120 }], 0)
    expect(first).toEqual([false])
    await page.waitForTimeout(40)
    await expect(page.locator('.space-pane')).toHaveCount(2)
    const transforms = await page.locator('.space-pane').evaluateAll((panes) =>
      panes.map((pane) => getComputedStyle(pane).transform)
    )
    expect(transforms.some((value) => value !== 'none' && value !== 'matrix(1, 0, 0, 1, 0, 0)')).toBe(true)

    const second = await wheel(page, LIST_TARGET, [{ deltaX: 40, wheelDeltaX: 120 }], 0)
    expect(second).toEqual([false])
    await page.waitForTimeout(80)
    await expect(page.locator('.space-pane')).toHaveCount(2)
    expect(await activeSpaceId(launched)).toBe(spaces[1].id)

    await waitFor(async () => (await page.locator('.space-pane').count()) === 1)
    await page.waitForTimeout(150)
    await wheel(page, LIST_TARGET, [{ deltaX: 40, wheelDeltaX: 120 }], 0)
    await waitFor(async () => (await activeSpaceId(launched)) === spaces[2].id)
    await waitFor(async () => (await page.locator('.space-pane').count()) === 1)

    await page.waitForTimeout(150)
    await wheel(page, LIST_TARGET, [{ deltaX: 40, wheelDeltaX: 120 }], 0)
    await page.waitForTimeout(350)
    expect(await activeSpaceId(launched)).toBe(spaces[2].id)
    await expect(page.locator('.space-pane')).toHaveCount(1)
  })
})

test('space swipe: a burst of accelerating wheel clicks switches one space', async () => {
  await withApp(async (launched) => {
    const { page, view } = launched
    await addSpaces(launched, ['Two', 'Three'])
    const spaces = (await view()).spaces
    const results = await wheel(
      page,
      LIST_TARGET,
      [
        { deltaX: 40, wheelDeltaX: 120 },
        { deltaX: 60, wheelDeltaX: 240 },
        { deltaX: 100, wheelDeltaX: 360 }
      ],
      10
    )
    expect(results.every((result) => result === false)).toBe(true)
    await page.waitForTimeout(400)
    await waitFor(async () => (await activeSpaceId(launched)) === spaces[1].id)
    await waitFor(async () => (await page.locator('.space-pane').count()) === 1)
    expect(await activeSpaceId(launched)).toBe(spaces[1].id)
  })
})

test('space swipe: shift plus vertical wheel scroll switches horizontally', async () => {
  await withApp(async (launched) => {
    const { page, view } = launched
    await addSpaces(launched, ['Two'])
    const spaces = (await view()).spaces
    const results = await wheel(
      page,
      LIST_TARGET,
      [{ deltaX: 0, deltaY: 40, shiftKey: true, wheelDeltaX: 0, wheelDeltaY: 120 }],
      0
    )
    expect(results).toEqual([false])
    await waitFor(async () => (await activeSpaceId(launched)) === spaces[1].id)
    await waitFor(async () => (await page.locator('.space-pane').count()) === 1)
  })
})

test('space swipe: works over Essentials unless it scrolls horizontally', async () => {
  await withApp(async (launched) => {
    const { page, view } = launched
    await addSpaces(launched, ['Two'])
    const spaces = (await view()).spaces
    const created = (await invokeFromPage(page, 'tabs.create', { url: 'about:blank' })) as { result: string }
    await waitFor(async () => Boolean((await view()).tabs[created.result]))
    await invokeFromPage(page, 'tabs.makeEssential', { tabId: created.result })
    await waitFor(async () => (await view()).placements[created.result]?.kind === 'essential')
    await waitFor(async () => (await page.locator('[data-testid="essential-tile"]').count()) === 1)

    const overEssentials = await wheel(page, '[data-testid="essentials"]', dragSteps(25, 10), 8)
    expect(overEssentials.every((result) => result === false)).toBe(true)
    await waitFor(async () => (await activeSpaceId(launched)) === spaces[1].id)
    await waitFor(async () => (await page.locator('.space-pane').count()) === 1)

    await invokeFromPage(page, 'spaces.activate', { spaceId: spaces[0].id })
    await waitFor(async () => (await activeSpaceId(launched)) === spaces[0].id)
    await waitForActiveSpaceLabel(page, spaces[0].name)
    await invokeFromPage(page, 'shell.setSidebarWidth', { width: 200 })
    await waitFor(async () => (await view()).settings.sidebarWidth === 200)
    for (let index = 0; index < 6; index += 1) {
      const tab = (await invokeFromPage(page, 'tabs.create', { url: `about:blank?essential=${index}` })) as {
        result: string
      }
      await invokeFromPage(page, 'tabs.makeEssential', { tabId: tab.result })
    }
    await waitFor(async () => (await page.locator('[data-testid="essential-tile"]').count()) === 7)
    await waitFor(async () => (await page.locator('[data-testid="essentials"]').getAttribute('data-overflow-right')) !== null)

    const scrollable = await wheel(page, '[data-testid="essentials"]', dragSteps(25, 10), 8)
    expect(scrollable.every((result) => result === true)).toBe(true)
    await page.waitForTimeout(300)
    expect(await activeSpaceId(launched)).toBe(spaces[0].id)
    await expect(page.locator('.space-pane')).toHaveCount(1)
  })
})

test('space swipe: a gesture is ignored while renaming a space', async () => {
  await withApp(async (launched) => {
    const { page, view } = launched
    await addSpaces(launched, ['Two'])
    const spaces = (await view()).spaces
    await page.locator('.space-button').first().dblclick()
    await page.locator('.space-rename-input').waitFor()
    const results = await wheel(page, LIST_TARGET, dragSteps(25, 10), 8)
    expect(results.every((result) => result === true)).toBe(true)
    await page.waitForTimeout(250)
    expect(await activeSpaceId(launched)).toBe(spaces[0].id)
    await expect(page.locator('.space-pane')).toHaveCount(1)
    await page.locator('.space-rename-input').press('Escape')
  })
})

test('space swipe: each space remembers its vertical scroll position', async () => {
  await withApp(async (launched) => {
    const { page, view } = launched
    await addSpaces(launched, ['Two'])
    const spaces = (await view()).spaces
    for (let index = 0; index < 30; index += 1) {
      await invokeFromPage(page, 'tabs.create', { url: `about:blank?tab=${index}` })
    }
    await waitFor(async () => Object.keys((await view()).tabs).length === 30)
    await waitFor(async () => (await page.locator('.regular-list [data-testid="tab-row"]').count()) === 30)
    const scroller = page.locator('.space-pane:not([inert]) .sidebar-scroll')
    const maxScroll = await scroller.evaluate((element) => element.scrollHeight - element.clientHeight)
    expect(maxScroll).toBeGreaterThan(80)
    await scroller.evaluate((element) => {
      element.scrollTop = 80
    })
    await page.waitForTimeout(80)

    await wheel(page, LIST_TARGET, dragSteps(25, 10), 8)
    await waitFor(async () => (await activeSpaceId(launched)) === spaces[1].id)
    await waitFor(async () => (await page.locator('.space-pane').count()) === 1)

    await wheel(page, LIST_TARGET, dragSteps(-25, 10), 8)
    await waitFor(async () => (await activeSpaceId(launched)) === spaces[0].id)
    await waitFor(async () => (await page.locator('.space-pane').count()) === 1)
    const restored = await page.locator('.space-pane .sidebar-scroll').evaluate((element) => element.scrollTop)
    expect(Math.abs(restored - 80)).toBeLessThan(2)
  })
})

test('space swipe: a long decaying edge flick returns while events keep arriving', async () => {
  await withApp(async (launched) => {
    const { page, view } = launched
    await addSpaces(launched, ['Two'])
    const spaces = (await view()).spaces
    const frames = await page.evaluate(async () => {
      const target = document.querySelector('.space-pane:not([inert]) .sidebar-scroll')
      if (!target) {
        throw new Error('missing target')
      }
      const pane = document.querySelector('.space-pane')
      if (!pane) {
        throw new Error('missing pane')
      }
      const states: string[] = []
      let delta = -16
      for (let index = 0; index < 40; index += 1) {
        const event = new WheelEvent('wheel', {
          deltaX: delta,
          deltaY: 0,
          deltaMode: 0,
          bubbles: true,
          cancelable: true
        })
        Object.defineProperty(event, 'wheelDeltaX', { value: delta * 3 + 1.5 })
        target.dispatchEvent(event)
        await new Promise((resolve) => setTimeout(resolve, 16))
        states.push(getComputedStyle(pane).transform)
        delta *= 0.85
      }
      return states
    })
    const isRest = (value: string): boolean => value === 'none' || value === 'matrix(1, 0, 0, 1, 0, 0)'
    const firstMoved = frames.findIndex((value) => !isRest(value))
    expect(firstMoved).toBeGreaterThanOrEqual(0)
    const restAfterMove = frames.findIndex((value, index) => index > firstMoved && isRest(value))
    expect(restAfterMove).toBeGreaterThan(firstMoved)
    expect(restAfterMove).toBeLessThan(frames.length - 5)
    expect(frames.slice(frames.length - 3).every(isRest)).toBe(true)
    await page.waitForTimeout(300)
    expect(await activeSpaceId(launched)).toBe(spaces[0].id)
    await expect(page.locator('.space-pane')).toHaveCount(1)
  })
})

test('space swipe: a late touchpad event past the idle limit settles back', async () => {
  await withApp(async (launched) => {
    const { page, view } = launched
    await addSpaces(launched, ['Two'])
    const spaces = (await view()).spaces
    await page.evaluate(() => {
      const target = document.querySelector('.space-pane:not([inert]) .sidebar-scroll')
      if (!target) {
        throw new Error('missing target')
      }
      const dispatch = (deltaX: number): void => {
        const event = new WheelEvent('wheel', { deltaX, deltaY: 0, deltaMode: 0, bubbles: true, cancelable: true })
        Object.defineProperty(event, 'wheelDeltaX', { value: deltaX * 3 + 1.5 })
        target.dispatchEvent(event)
      }
      dispatch(20)
      const until = performance.now() + 150
      while (performance.now() < until) {
        continue
      }
      dispatch(5)
    })
    await page.waitForTimeout(500)
    expect(await activeSpaceId(launched)).toBe(spaces[0].id)
    await expect(page.locator('.space-pane')).toHaveCount(1)
    const transform = await page.locator('.space-pane').first().evaluate((element) => (element as HTMLElement).style.transform)
    expect(transform).toBe('')
  })
})
