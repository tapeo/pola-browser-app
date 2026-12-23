import { describe, expect, it } from 'vitest'
import { generatePassword } from './generator'

describe('password generator', () => {
  it('returns a strong password with every character group', () => {
    const value = generatePassword()
    expect(value).toHaveLength(20)
    expect(/[a-z]/.test(value)).toBe(true)
    expect(/[A-Z]/.test(value)).toBe(true)
    expect(/[2-9]/.test(value)).toBe(true)
    expect(/[!@#$%^&*\-_=+]/.test(value)).toBe(true)
  })

  it('avoids ambiguous characters', () => {
    for (let index = 0; index < 50; index += 1) {
      const value = generatePassword(24)
      expect(value).not.toMatch(/[0O1lI]/)
    }
  })

  it('respects the minimum length and changes between calls', () => {
    expect(generatePassword(4).length).toBeGreaterThanOrEqual(12)
    expect(generatePassword()).not.toBe(generatePassword())
  })
})
