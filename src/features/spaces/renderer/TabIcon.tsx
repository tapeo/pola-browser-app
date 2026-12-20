import { useState } from 'react'

import { Icon } from '@/shared/renderer/ui/Icon'
import type { TabView } from '@/shared/common/types'

interface Props {
  tab: TabView
}

export function TabIcon({ tab }: Props) {
  const [loadedFavicon, setLoadedFavicon] = useState<string | null>(null)
  const [failedFavicon, setFailedFavicon] = useState<string | null>(null)
  const favicon = tab.record.favicon
  const faviconUsable = Boolean(favicon) && (favicon.startsWith('data:image/') || favicon.startsWith('http') || favicon.startsWith('blob:'))
  const imageFailed = faviconUsable && failedFavicon === favicon
  if (faviconUsable && !imageFailed) {
    let imageClass = 'tab-favicon-image'
    if (loadedFavicon === favicon) {
      imageClass = 'tab-favicon-image tab-favicon-image-loaded'
    }
    return (
      <span className="tab-favicon">
        <img
          key={favicon}
          className={imageClass}
          src={favicon}
          alt=""
          draggable={false}
          onLoad={() => setLoadedFavicon(favicon)}
          onError={() => setFailedFavicon(favicon)}
        />
      </span>
    )
  }
  const showPending = tab.runtime.faviconPending || (!faviconUsable && tab.runtime.loading)
  if (showPending) {
    return (
      <span className="tab-favicon tab-favicon-pending">
        <span className="tab-favicon-ring" />
        <Icon name="globe" size={16} className="tab-favicon-globe-reduced" />
      </span>
    )
  }
  return (
    <span className="tab-favicon tab-favicon-globe">
      <Icon name="globe" size={16} />
    </span>
  )
}
