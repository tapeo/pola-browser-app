import { useEffect, useState } from 'react'
import type { ViewState } from '@/shared/common/types'
import { withShortcutTitle } from '@/shared/common/shortcuts'
import { invoke, useUiEvents } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { shortcutForCommand } from '@/shared/renderer/platform'
import { IconButton } from '@/shared/renderer/ui/components'
import { Icon } from '@/shared/renderer/ui/Icon'

const CONFIRMATION_MS = 1100

export function CopyAddressButton({ view }: { view: ViewState }) {
  const [copies, setCopies] = useState(0)
  const [copied, setCopied] = useState(false)

  useUiEvents((event) => {
    if (event.type === 'address-copied') {
      setCopies((count) => count + 1)
      setCopied(true)
    }
  })

  useEffect(() => {
    if (!copied) {
      return undefined
    }
    const timer = window.setTimeout(() => setCopied(false), CONFIRMATION_MS)
    return () => window.clearTimeout(timer)
  }, [copied, copies])

  const label = t('Copy address')
  let icon: 'copy' | 'check' = 'copy'
  let status = ''
  if (copied) {
    icon = 'check'
    status = t('Address copied')
  }
  let glyphClass = 'url-copy-glyph'
  if (copies > 0) {
    glyphClass += ' url-copy-pop'
  }
  let className = 'url-copy'
  if (copied) {
    className += ' url-copy-done'
  }

  return (
    <>
      <IconButton
        small
        icon={icon}
        label={label}
        title={withShortcutTitle(label, shortcutForCommand(view, 'navigation.copyUrl'))}
        className={className}
        onClick={() => void invoke('navigation.copyUrl')}
      >
        <span key={icon} className={glyphClass}>
          <Icon name={icon} size={14} />
        </span>
      </IconButton>
      <span className="ui-visually-hidden" role="status">
        {status}
      </span>
    </>
  )
}
