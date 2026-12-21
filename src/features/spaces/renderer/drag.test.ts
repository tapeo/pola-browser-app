import { beforeEach, describe, expect, it, vi } from 'vitest'

const invoked = vi.hoisted(() => [] as { command: string; args: unknown }[])

vi.mock('@/shared/renderer/pola', () => ({
  invoke: (command: string, args?: unknown) => {
    invoked.push({ command, args })
    return Promise.resolve({ ok: true })
  }
}))

import { clearDraggingTabLocal, getDraggingTab, setDraggingTab } from './drag'

describe('sidebar tab drag state', () => {
  beforeEach(() => {
    clearDraggingTabLocal()
    invoked.length = 0
  })

  it('notifies the main process when a tab drag starts and ends', () => {
    setDraggingTab('t1')
    expect(getDraggingTab()).toBe('t1')
    expect(invoked).toEqual([{ command: 'spaces.tabDragStart', args: { tabId: 't1' } }])
    setDraggingTab(null)
    expect(getDraggingTab()).toBeNull()
    expect(invoked).toEqual([
      { command: 'spaces.tabDragStart', args: { tabId: 't1' } },
      { command: 'spaces.tabDragEnd', args: {} }
    ])
  })

  it('clears the local drag state without notifying the main process', () => {
    setDraggingTab('t2')
    invoked.length = 0
    clearDraggingTabLocal()
    expect(getDraggingTab()).toBeNull()
    expect(invoked).toEqual([])
  })

  it('prepares the drop overlay once before the first drag', async () => {
    vi.resetModules()
    const prepared = await import('./drag')
    prepared.prepareTabDrag()
    prepared.prepareTabDrag()
    expect(invoked).toEqual([{ command: 'spaces.tabDragPrepare', args: {} }])
  })
})
