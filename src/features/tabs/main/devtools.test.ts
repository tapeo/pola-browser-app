import { describe, expect, it } from 'vitest'
import type { WebContents } from 'electron'
import { ensureDevToolsDocked, toggleDevTools } from './devtools'

interface FakeWebContents {
  webContents: WebContents
  calls: string[]
}

function fakeWebContents(options?: { open?: boolean; destroyed?: boolean }): FakeWebContents {
  const calls: string[] = []
  let open = options?.open ?? false
  const wc = {
    isDestroyed: () => options?.destroyed ?? false,
    isDevToolsOpened: () => open,
    openDevTools: (opts: { mode?: string; activate?: boolean }) => {
      calls.push(`open:${opts.mode}:${String(opts.activate)}`)
      open = true
    },
    closeDevTools: () => {
      calls.push('close')
      open = false
    },
    focus: () => {
      calls.push('focus')
    }
  }
  return { webContents: wc as unknown as WebContents, calls }
}

describe('toggleDevTools', () => {
  it('does nothing without a webContents', () => {
    expect(toggleDevTools(null)).toBe(false)
  })

  it('does nothing for a destroyed webContents', () => {
    const fake = fakeWebContents({ destroyed: true })
    expect(toggleDevTools(fake.webContents)).toBe(false)
    expect(fake.calls).toEqual([])
  })

  it('opens docked on the right with activation when closed', () => {
    const fake = fakeWebContents({ open: false })
    expect(toggleDevTools(fake.webContents)).toBe(true)
    expect(fake.calls).toEqual(['open:right:true'])
  })

  it('closes and refocuses the page when open', () => {
    const fake = fakeWebContents({ open: true })
    expect(toggleDevTools(fake.webContents)).toBe(true)
    expect(fake.calls).toEqual(['close', 'focus'])
  })
})

describe('ensureDevToolsDocked', () => {
  it('opens docked on the right without activation when closed', () => {
    const fake = fakeWebContents({ open: false })
    ensureDevToolsDocked(fake.webContents)
    expect(fake.calls).toEqual(['open:right:false'])
  })

  it('does nothing when already open', () => {
    const fake = fakeWebContents({ open: true })
    ensureDevToolsDocked(fake.webContents)
    expect(fake.calls).toEqual([])
  })

  it('does nothing without a webContents', () => {
    expect(() => ensureDevToolsDocked(null)).not.toThrow()
  })
})
