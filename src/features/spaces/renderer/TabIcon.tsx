import { useState } from 'react'

import { isPrivateProfileId } from '@/shared/common/profiles'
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
  const showRing = tab.runtime.navigating || tab.runtime.loading || tab.runtime.faviconPending
  let ringClass = 'tab-favicon-ring'
  if (isPrivateProfileId(tab.record.profileId)) {
    ringClass += ' private'
  }
  const ring = showRing ? <span className={ringClass} /> : null
  if (faviconUsable && !imageFailed) {
    let imageClass = 'tab-favicon-image'
    if (loaded) {
      imageClass = 'tab-favicon-image tab-favicon-image-loaded'
    }
    return (
      <span className="tab-favicon">
        {ring}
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
  let emptyClass = 'tab-favicon tab-favicon-globe'
  if (showRing) {
    emptyClass = 'tab-favicon tab-favicon-pending'
  }
  return (
    <span className={emptyClass}>
      {ring}
      <Icon name="globe" size={16} />
    </span>
  )
}
