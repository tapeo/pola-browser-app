import { useEffect, useState } from 'react'

import type { DrmBrowserIcons } from '../shared/contract'

export function useBrowserIcons(): DrmBrowserIcons {
  const [icons, setIcons] = useState<DrmBrowserIcons>({})
  useEffect(() => {
    let active = true
    void window.pola.invoke('drm.browserIcons').then((response) => {
      if (active && response.ok) {
        setIcons(response.result as DrmBrowserIcons)
      }
    })
    return () => {
      active = false
    }
  }, [])
  return icons
}
