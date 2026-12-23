import { useState } from 'react'

import { Icon } from '@/shared/renderer/ui/Icon'
import type { TabView } from '@/shared/common/types'

interface Props {
  tab: TabView
  // A badge is shown over the icon: sites that draw their own count in the live icon would show it twice.
  badged?: boolean
}

function isUsableFavicon(favicon: string): boolean {
  if (!favicon) {
    return false
  }
  return favicon.startsWith('data:image/') || favicon.startsWith('http') || favicon.startsWith('blob:')
}

export function TabIcon({ tab, badged }: Props) {
  const [loaded, setLoaded] = useState(false)
  const [failedFavicon, setFailedFavicon] = useState<string | null>(null)
  let favicon = tab.record.favicon
  if (tab.runtime.liveFavicon && !badged) {
    favicon = tab.runtime.liveFavicon
  }
  const faviconUsable = isUsableFavicon(favicon)
  const imageFailed = faviconUsable && failedFavicon === favicon
  if (faviconUsable && !imageFailed) {
    let imageClass = 'tab-favicon-image'
    if (loaded) {
      imageClass = 'tab-favicon-image tab-favicon-image-loaded'
    }
    return (
      <span className="tab-favicon">
        <img
          className={imageClass}
          src={favicon}
          alt=""
          draggable={false}
          onLoad={() => setLoaded(true)}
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
