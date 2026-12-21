import { describe, expect, it } from 'vitest'
import { isPrivateProfileId, isPrivateSpace, nextEmoji, PRIVATE_PROFILE_ID, privateProfile, migrateProfilesSlice, profileLabel } from './profiles'

describe('profile helpers', () => {
  it('suggests the first unused emoji and falls back when all are used', () => {
    expect(nextEmoji([])).toBe('🏠')
    expect(nextEmoji(['🏠'])).toBe('💼')
    expect(nextEmoji(['🏠', '💼', '🎓'])).toBe('💻')
    const allEmojis = [
      '🏠',
      '💼',
      '🎓',
      '💻',
      '🎮',
      '🛒',
      '🎨',
      '🎧',
      '📚',
      '🧪',
      '🔒',
      '🌱',
      '⚽',
      '🍿',
      '🐱',
      '🙂'
    ]
    expect(nextEmoji(allEmojis)).toBe('🏠')
    expect(nextEmoji(['🏠', '🦊'])).toBe('💼')
  })

  it('identifies the private profile and private spaces', () => {
    expect(isPrivateProfileId(PRIVATE_PROFILE_ID)).toBe(true)
    expect(isPrivateProfileId('pr_1')).toBe(false)
    expect(privateProfile().name).toBe('Private')
    expect(privateProfile().id).toBe(PRIVATE_PROFILE_ID)
    expect(isPrivateSpace({ private: true })).toBe(true)
    expect(isPrivateSpace({})).toBe(false)
    expect(isPrivateSpace(null)).toBe(false)
  })

  it('builds the profile label with the emoji', () => {
    expect(profileLabel({ emoji: '🏠', name: 'Personal' })).toBe('🏠 Personal')
  })

  it('migrates v1 profiles with distinct emojis and keeps other fields', () => {
    const old = {
      profiles: [
        { id: 'p1', name: 'Personal', color: 'blue', createdAt: 1 },
        { id: 'p2', name: 'Work', color: 'purple', createdAt: 2 }
      ]
    }
    expect(migrateProfilesSlice(1, old)).toEqual({
      profiles: [
        { id: 'p1', name: 'Personal', emoji: '🏠', color: 'blue', createdAt: 1 },
        { id: 'p2', name: 'Work', emoji: '💼', color: 'purple', createdAt: 2 }
      ]
    })
  })
})
