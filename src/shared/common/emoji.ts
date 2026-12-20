const RGI_EMOJI_PATTERN = new RegExp('^\\p{RGI_Emoji}$', 'v')
const EMOJI_PATTERN = /^\p{Emoji}$/u

export function toSingleEmoji(input: string): string | undefined {
  const trimmed = input.trim()
  if (!trimmed) {
    return undefined
  }
  const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' })
  const segments = [...segmenter.segment(trimmed)]
  if (segments.length !== 1) {
    return undefined
  }
  const grapheme = segments[0].segment
  if (RGI_EMOJI_PATTERN.test(grapheme)) {
    return grapheme
  }
  if (EMOJI_PATTERN.test(grapheme)) {
    const qualified = `${grapheme}\uFE0F`
    if (RGI_EMOJI_PATTERN.test(qualified)) {
      return qualified
    }
  }
  return undefined
}

export function isProfileEmoji(value: string): boolean {
  return toSingleEmoji(value) === value
}
