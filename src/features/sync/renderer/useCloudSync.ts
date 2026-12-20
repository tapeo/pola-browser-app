import { usePolaView } from '@/shared/renderer/pola'

export function useCloudSync() {
  const view = usePolaView()
  return view?.sync ?? null
}
