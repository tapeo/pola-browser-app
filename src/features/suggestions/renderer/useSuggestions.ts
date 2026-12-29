import { useEffect, useRef, useState } from 'react'
import { invoke } from '@/shared/renderer/pola'
import { MAX_SUGGESTIONS, type SuggestionItem } from '../shared/types'

interface UseSuggestionsOptions {
  enabled: boolean
  text: string
  profileId: string
  limit?: number
  visitsOnly?: boolean
}

export function useSuggestions({ enabled, text, profileId, limit, visitsOnly }: UseSuggestionsOptions): SuggestionItem[] {
  const [items, setItems] = useState<SuggestionItem[]>([])
  const requestRef = useRef(0)

  useEffect(() => {
    requestRef.current += 1
    const requestId = requestRef.current
    const query = text.trim()
    if (!enabled || !query || !profileId) {
      setItems([])
      return
    }
    const timer = setTimeout(() => {
      void invoke('suggestions.query', {
        query,
        profileId,
        limit: limit ?? MAX_SUGGESTIONS,
        visitsOnly: visitsOnly === true
      }).then((result) => {
        if (requestRef.current !== requestId || !result.ok) {
          return
        }
        const next = Array.isArray(result.result) ? (result.result as SuggestionItem[]) : []
        setItems(next)
      })
    }, 30)
    return () => {
      clearTimeout(timer)
    }
  }, [enabled, text, profileId, limit, visitsOnly])

  return items
}

interface SelectionState {
  selectedIndex: number
  setSelectedIndex: (index: number) => void
  resetSelection: () => void
}

export function useSuggestionSelection(items: SuggestionItem[]): SelectionState {
  const [selectedIndex, setSelectedIndex] = useState(-1)
  useEffect(() => {
    setSelectedIndex(-1)
  }, [items])
  return {
    selectedIndex: Math.min(selectedIndex, items.length - 1),
    setSelectedIndex,
    resetSelection: () => setSelectedIndex(-1)
  }
}

export function moveSuggestionSelection(current: number, count: number, direction: 1 | -1): number {
  if (count <= 0) {
    return -1
  }
  const total = count + 1
  const position = current + 1
  const next = (position + direction + total) % total
  return next - 1
}
