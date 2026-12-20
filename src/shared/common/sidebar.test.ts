import { describe, expect, it } from 'vitest'
import { sidebarInset } from '@/shared/common/sidebar'

describe('sidebarInset', () => {
  it('adds the divider when the sidebar is shown', () => {
    expect(sidebarInset(268, true)).toBe(269)
  })

  it('returns zero when the sidebar is hidden', () => {
    expect(sidebarInset(268, false)).toBe(0)
  })
})
