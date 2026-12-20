import { toSingleEmoji } from '@/shared/common/emoji'

const ICON_EMOJIS: Record<string, string> = {
  construction: '🚧',
  people: '👥',
  star: '⭐',
  bulb: '💡',
  leaf: '🍃',
  pizza: '🍕',
  heart: '❤️',
  planet: '🪐',
  code: '💻',
  book: '📚'
}

const FALLBACK_EMOJI = '🌐'

export function arcSpaceEmoji(emoji?: string | null, icon?: string | null): string {
  if (emoji) {
    const single = toSingleEmoji(emoji)
    if (single) {
      return single
    }
  }
  if (icon) {
    const mapped = ICON_EMOJIS[icon.trim().toLowerCase()]
    if (mapped) {
      return mapped
    }
  }
  return FALLBACK_EMOJI
}
