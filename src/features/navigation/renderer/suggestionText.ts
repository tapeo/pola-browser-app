import { resolveAddress } from '@/shared/common/url'
import type { SuggestionItem } from '@/features/suggestions/shared/types'

export function suggestionText(item: SuggestionItem): string {
  if (item.kind === 'query') {
    return item.query
  }
  if (resolveAddress(item.displayUrl) === item.url) {
    return item.displayUrl
  }
  return item.url
}
