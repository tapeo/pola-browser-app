import { useEffect, useRef } from 'react'
import type { ViewState } from '@/shared/common/types'
import { isPrivateProfileId } from '@/shared/common/profiles'
import { createThemeApplyState } from '@/shared/renderer/theme'
import {
  LOADING_BAR_DELAY_MS,
  LOADING_BAR_GROW_AT_MS,
  LOADING_BAR_TRACK_START_MS,
  LOADING_BAR_WINDOW_NAME,
  loadingBarFinishVisible,
  loadingBarPhase
} from '@/features/tabs/shared/loadingBar'
import {
  applyLoadingBarTheme,
  ensureLoadingBarDocument,
  hideLoadingBarDocument,
  setLoadingBarPhase,
  setLoadingBarPrivate
} from '../loadingbar/loadingBarDocument'

export function useLoadingBar(view: ViewState | null): void {
  const viewRef = useRef<ViewState | null>(view)
  const barRef = useRef<Window | null>(null)
  const themeRef = useRef(createThemeApplyState())
  const shownKeyRef = useRef('')
  const activeKeyRef = useRef('')
  const navigatingRef = useRef(false)
  const privateRef = useRef(false)
  const timerRef = useRef<number | null>(null)

  viewRef.current = view

  const clearTimer = (): void => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  const ensureBar = (): Window | null => {
    let bar = barRef.current
    if (bar && !bar.closed) {
      return bar
    }
    const opened = window.open('about:blank', LOADING_BAR_WINDOW_NAME)
    if (!opened) {
      barRef.current = null
      return null
    }
    bar = opened
    barRef.current = bar
    themeRef.current = createThemeApplyState()
    try {
      ensureLoadingBarDocument(bar.document)
      const current = viewRef.current
      if (current) {
        applyLoadingBarTheme(current, themeRef.current, bar.document)
      }
    } catch {
      barRef.current = null
      return null
    }
    return bar
  }

  const applyPhase = (bar: Window, phase: string, elapsed: number, privateTab: boolean): void => {
    const doc = bar.document
    ensureLoadingBarDocument(doc)
    setLoadingBarPrivate(doc, privateTab)
    setLoadingBarPhase(doc, phase, elapsed)
  }

  const runLoading = (startKey: string, startedAt: number): void => {
    if (activeKeyRef.current !== startKey) {
      return
    }
    const bar = ensureBar()
    if (!bar) {
      return
    }
    const elapsed = Date.now() - startedAt
    const privateTab = privateRef.current
    const phase = loadingBarPhase(elapsed)
    if (phase === 'hidden') {
      hideLoadingBarDocument(bar.document)
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null
        if (activeKeyRef.current === startKey && navigatingRef.current) {
          runLoading(startKey, startedAt)
        }
      }, Math.max(0, LOADING_BAR_DELAY_MS - elapsed))
      return
    }
    applyPhase(bar, phase, elapsed, privateTab)
    let nextBoundary: number | null = null
    if (phase === 'pulse') {
      nextBoundary = LOADING_BAR_GROW_AT_MS
    } else if (phase === 'grow') {
      nextBoundary = LOADING_BAR_TRACK_START_MS
    }
    if (nextBoundary !== null) {
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null
        if (activeKeyRef.current === startKey && navigatingRef.current) {
          runLoading(startKey, startedAt)
        }
      }, Math.max(0, nextBoundary - elapsed) + 4)
    }
  }

  useEffect(() => {
    if (!view) {
      return undefined
    }
    const bar = barRef.current
    if (bar && !bar.closed) {
      try {
        applyLoadingBarTheme(view, themeRef.current, bar.document)
      } catch {
        barRef.current = null
      }
    } else if (bar && bar.closed) {
      barRef.current = null
    }
    clearTimer()
    const activeId = view.activeTabId
    const tab = activeId ? view.tabs[activeId] : undefined
    const runtime = tab ? tab.runtime : undefined
    const record = tab ? tab.record : undefined
    const previewActive = Boolean(view.linkPreview?.previewTabId)
    const canShow = Boolean(activeId && runtime && record && !view.htmlFullScreen && !previewActive)
    if (!canShow || !runtime || !record) {
      const live = barRef.current
      if (live && !live.closed) {
        try {
          hideLoadingBarDocument(live.document)
        } catch {
          // bar window is closing
        }
      }
      shownKeyRef.current = ''
      activeKeyRef.current = ''
      navigatingRef.current = false
      return undefined
    }
    const startKey = `${activeId}:${runtime.navigationStartedAt}`
    activeKeyRef.current = startKey
    navigatingRef.current = runtime.navigating
    privateRef.current = isPrivateProfileId(record.profileId)
    const now = Date.now()
    if (runtime.navigating && runtime.navigationStartedAt > 0) {
      const elapsed = now - runtime.navigationStartedAt
      if (elapsed < LOADING_BAR_DELAY_MS) {
        shownKeyRef.current = ''
        const live = barRef.current
        if (live && !live.closed) {
          try {
            hideLoadingBarDocument(live.document)
          } catch {
            // bar window is closing
          }
        }
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null
          if (activeKeyRef.current === startKey && navigatingRef.current) {
            shownKeyRef.current = startKey
            runLoading(startKey, runtime.navigationStartedAt)
          }
        }, LOADING_BAR_DELAY_MS - elapsed)
        return () => clearTimer()
      }
      shownKeyRef.current = startKey
      runLoading(startKey, runtime.navigationStartedAt)
      return () => clearTimer()
    }
    if (
      runtime.navigationEndedAt !== null &&
      shownKeyRef.current === startKey &&
      loadingBarFinishVisible(now - runtime.navigationEndedAt)
    ) {
      const live = ensureBar()
      if (live) {
        try {
          applyPhase(live, 'finish', now - runtime.navigationEndedAt, privateRef.current)
        } catch {
          barRef.current = null
        }
      }
      return () => clearTimer()
    }
    const live = barRef.current
    if (live && !live.closed) {
      try {
        hideLoadingBarDocument(live.document)
      } catch {
        // bar window is closing
      }
    }
    shownKeyRef.current = ''
    return () => clearTimer()
  }, [view])
}
