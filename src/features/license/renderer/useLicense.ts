import { usePolaView } from '@/shared/renderer/pola'

export function useLicense() {
  const view = usePolaView()
  return view?.license ?? null
}
