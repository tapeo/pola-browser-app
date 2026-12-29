import { describe, expect, it } from 'vitest'
import { shouldClearClipboard } from './clipboard'

describe('password clipboard clearing', () => {
  it('clears only while the copied password is still in the clipboard', () => {
    expect(shouldClearClipboard('secret-1', 'secret-1')).toBe(true)
    expect(shouldClearClipboard('secret-1', 'something else')).toBe(false)
    expect(shouldClearClipboard('', '')).toBe(false)
  })
})
