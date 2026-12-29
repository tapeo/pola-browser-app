import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { TabView } from '@/shared/common/types'

const invoked = vi.hoisted(() => [] as { command: string; args: unknown }[])

vi.mock('@/shared/renderer/pola', () => ({
  invoke: (command: string, args?: unknown) => {
    invoked.push({ command, args })
    return Promise.resolve({ ok: true })
  }
}))

import { PREWARM_HOVER_MS, prewarmPointerDown, prewarmPointerEnter, prewarmPointerLeave } from './tabPrewarm'

function tab(id: string, overrides: Partial<TabView> = {}): TabView {
  const base = {
    record: { id, url: 'https://example.com/page', profileId: 'p1' },
    runtime: { loaded: false, crashed: false },
    inOtherWindow: false
  } as unknown as TabView
  return { ...base, ...overrides } as TabView
}

function press(button: number, target: EventTarget | null): Parameters<typeof prewarmPointerDown>[0] {
  return { button, target } as Parameters<typeof prewarmPointerDown>[0]
}

describe('tab prewarm', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    invoked.length = 0
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('preconnects a web tab after the pointer rests on it', () => {
    prewarmPointerEnter(tab('t1'))
    vi.advanceTimersByTime(PREWARM_HOVER_MS - 1)
    expect(invoked).toEqual([])
    vi.advanceTimersByTime(1)
    expect(invoked).toEqual([{ command: 'tabs.preconnect', args: { tabId: 't1' } }])
  })

  it('drops the hover preconnect when the pointer leaves first', () => {
    prewarmPointerEnter(tab('t1'))
    prewarmPointerLeave('t1')
    vi.advanceTimersByTime(PREWARM_HOVER_MS * 2)
    expect(invoked).toEqual([])
  })

  it('starts loading the tab on a primary press without waiting for the release', () => {
    prewarmPointerDown(press(0, null), tab('t1'))
    expect(invoked).toEqual([{ command: 'tabs.prepare', args: { tabId: 't1' } }])
  })

  it('ignores other buttons, the row action and tabs that need no prewarm', () => {
    const action = { closest: () => ({}) } as unknown as EventTarget
    prewarmPointerDown(press(1, null), tab('t1'))
    prewarmPointerDown(press(0, action), tab('t2'))
    prewarmPointerDown(press(0, null), tab('t3', { runtime: { loaded: true } as TabView['runtime'] }))
    prewarmPointerDown(press(0, null), tab('t4', { runtime: { crashed: true } as TabView['runtime'] }))
    prewarmPointerDown(press(0, null), tab('t5', { inOtherWindow: true }))
    expect(invoked).toEqual([])
  })

  it('skips the hover preconnect for tabs that are not web pages or are already loaded', () => {
    prewarmPointerEnter(tab('t1', { record: { id: 't1', url: 'about:blank', profileId: 'p1' } as TabView['record'] }))
    prewarmPointerEnter(tab('t2', { runtime: { loaded: true } as TabView['runtime'] }))
    vi.advanceTimersByTime(PREWARM_HOVER_MS * 2)
    expect(invoked).toEqual([])
  })

  it('starts loading a local file tab on press', () => {
    prewarmPointerDown(press(0, null), tab('t1', { record: { id: 't1', url: 'file:///tmp/page.html', profileId: 'p1' } as TabView['record'] }))
    expect(invoked).toEqual([{ command: 'tabs.prepare', args: { tabId: 't1' } }])
  })
})
