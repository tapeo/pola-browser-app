import { describe, expect, it } from 'vitest'
import { parseTitleCount } from './title-count'

describe('parseTitleCount', () => {
  it('reads a leading count', () => {
    expect(parseTitleCount('(3) Chat', 'example.com')).toBe(3)
    expect(parseTitleCount('(12) Inbox - Site', 'example.com')).toBe(12)
    expect(parseTitleCount('(9+) Feed', 'example.com')).toBe(9)
  })

  it('ignores zero and missing counts', () => {
    expect(parseTitleCount('(0) Chat', 'example.com')).toBeNull()
    expect(parseTitleCount('Chat', 'example.com')).toBeNull()
    expect(parseTitleCount('Chat (3)', 'example.com')).toBeNull()
    expect(parseTitleCount('(3)', 'example.com')).toBeNull()
    expect(parseTitleCount('', 'example.com')).toBeNull()
  })

  it('ignores very long numbers', () => {
    expect(parseTitleCount('(12345) Chat', 'example.com')).toBeNull()
  })

  it('reads the Gmail inbox format only on Gmail', () => {
    expect(parseTitleCount('Inbox (7) - me@example.com - Gmail', 'mail.google.com')).toBe(7)
    expect(parseTitleCount('Inbox (7) - me@example.com - Gmail', 'example.com')).toBeNull()
  })
})
