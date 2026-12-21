import { PROFILE_EMOJIS } from './constants'
import type { Profile, Space } from './types'

export const PRIVATE_PROFILE_ID = 'private'
export const PRIVATE_PROFILE_NAME = 'Private'
export const PRIVATE_PROFILE_EMOJI = '🕶️'

export function isPrivateProfileId(profileId: string | null | undefined): boolean {
  return profileId === PRIVATE_PROFILE_ID
}

export function isPrivateSpace(space: Pick<Space, 'private'> | null | undefined): boolean {
  return Boolean(space?.private)
}

export function privateProfile(): Profile {
  return {
    id: PRIVATE_PROFILE_ID,
    name: PRIVATE_PROFILE_NAME,
    emoji: PRIVATE_PROFILE_EMOJI,
    color: 'purple',
    createdAt: 0
  }
}

interface StoredProfileV1 {
  id: string
  name: string
  color: string
  createdAt: number
}

export function nextEmoji(used: string[]): string {
  for (const option of PROFILE_EMOJIS) {
    if (!used.includes(option.emoji)) {
      return option.emoji
    }
  }
  return PROFILE_EMOJIS[0].emoji
}

export function profileLabel(profile: Pick<Profile, 'emoji' | 'name'>): string {
  return `${profile.emoji} ${profile.name}`
}

export function migrateProfilesSlice(version: number, data: unknown): unknown {
  if (version !== 1) {
    return data
  }
  const stored = data as { profiles: StoredProfileV1[] }
  const used: string[] = []
  const profiles = stored.profiles.map((profile) => {
    const emoji = nextEmoji(used)
    used.push(emoji)
    return { ...profile, emoji }
  })
  return { profiles }
}
