import { useEffect, useRef, useState } from 'react'
import type { CommandResult, UiEvent, ViewState } from '@/shared/common/types'
import { setRendererLocale, t } from './i18n'

export async function invoke(command: string, args?: unknown): Promise<CommandResult> {
  const result = await window.pola.invoke(command, args)
  if (!result.ok) {
    console.error(`[pola] command ${command} failed: ${result.error}`)
  }
  return result
}

export async function invokeOrThrow(command: string, args?: unknown): Promise<unknown> {
  const result = await window.pola.invoke(command, args)
  if (!result.ok) {
    throw new Error(result.error ?? t('Unknown error'))
  }
  return result.result
}

export function usePolaView(): ViewState | null {
  const [view, setView] = useState<ViewState | null>(null)
  useEffect(() => {
    return window.pola.onView((next) => {
      setRendererLocale(next.locale)
      setView(next)
    })
  }, [])
  return view
}

export function useUiEvents(handler: (event: UiEvent) => void): void {
  const handlerRef = useRef(handler)
  handlerRef.current = handler
  useEffect(() => {
    const listener = (event: UiEvent) => handlerRef.current(event)
    const unsubscribe = window.pola.onUi(listener)
    return () => {
      unsubscribe()
    }
  }, [])
}
