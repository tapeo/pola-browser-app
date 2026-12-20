import { describe, expect, it } from 'vitest'
import { extensionRowState } from './extensionRowState'

describe('extension row state', () => {
  it('shows idle when nothing is known about the extension', () => {
    expect(extensionRowState('a', new Set(), new Set(), new Set())).toBe('idle')
  })

  it('prefers installed over pending and failed', () => {
    expect(extensionRowState('a', new Set(['a']), new Set(['a']), new Set(['a']))).toBe('installed')
  })

  it('prefers pending over failed', () => {
    expect(extensionRowState('a', new Set(), new Set(['a']), new Set(['a']))).toBe('installing')
  })

  it('shows failed when the last attempt failed', () => {
    expect(extensionRowState('a', new Set(), new Set(), new Set(['a']))).toBe('failed')
  })
})
