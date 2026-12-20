import { describe, expect, it } from 'vitest'
import { PROFILE_EMOJIS } from './constants'
import { isProfileEmoji, toSingleEmoji } from './emoji'

describe('emoji validation', () => {
  it('accepts single RGI emoji, skin tones, ZWJ sequences, flags and text-qualified emoji', () => {
    expect(toSingleEmoji('🦊')).toBe('🦊')
    expect(toSingleEmoji('👍🏽')).toBe('👍🏽')
    expect(toSingleEmoji('👩‍💻')).toBe('👩‍💻')
    expect(toSingleEmoji('🇮🇹')).toBe('🇮🇹')
    expect(toSingleEmoji('✈')).toBe('✈️')
    expect(toSingleEmoji(' 🦊 ')).toBe('🦊')
  })

  it('rejects empty strings, text and multiple emoji', () => {
    expect(toSingleEmoji('')).toBeUndefined()
    expect(toSingleEmoji('a')).toBeUndefined()
    expect(toSingleEmoji('⌘')).toBeUndefined()
    expect(toSingleEmoji('🦊🐼')).toBeUndefined()
    expect(toSingleEmoji('🦊a')).toBeUndefined()
  })

  it('accepts every suggested profile emoji', () => {
    for (const option of PROFILE_EMOJIS) {
      expect(isProfileEmoji(option.emoji)).toBe(true)
    }
  })
})
