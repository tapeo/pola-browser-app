import { usePolaView } from '@/shared/renderer/pola'

export function useUpdater() {
  const view = usePolaView()
  return view?.updater ?? null
}
