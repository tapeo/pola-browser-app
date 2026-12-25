import { useEffect, useRef, useState } from 'react'
import { folderNameFromPath, formatBytes } from '@/shared/common/format'
import type { DownloadItemView, ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { currentLocale, t } from '@/shared/renderer/i18n'
import { currentPlatformCopy, shortcutForCommand, withShortcutTitle } from '@/shared/renderer/platform'
import { Icon } from '@/shared/renderer/ui/Icon'
import { IconButton, ProgressBar, ProgressRing } from '@/shared/renderer/ui/components'
import { isActive, itemIcon, progressPercent } from './downloadItem'
import { completedIds, newlyCompleted } from './downloadModel'

interface Props {
  view: ViewState
}

const FINISHED_VISIBLE_MS = 8000

function activeBar(view: ViewState) {
  const active = view.downloads.filter(isActive)
  let icon = <Icon name="download" size={20} />
  let title = ''
  let stateText = ''
  let progress = 0
  let tooltip = ''
  if (active.length === 1) {
    const item = active[0]
    icon = itemIcon(item, 24)
    title = item.filename
    tooltip = item.path
    const folder = folderNameFromPath(item.path)
    if (item.state === 'paused') {
      stateText = t('Paused · {folder}', { folder })
    } else if (item.totalBytes > 0) {
      stateText = `${t('{received} of {total}', { received: formatBytes(item.receivedBytes, currentLocale()), total: formatBytes(item.totalBytes, currentLocale()) })} · ${folder}`
    } else {
      stateText = `${formatBytes(item.receivedBytes, currentLocale())} · ${folder}`
    }
    progress = progressPercent(item)
  } else {
    let received = 0
    let total = 0
    for (const item of active) {
      received += item.receivedBytes
      total += item.totalBytes
    }
    title = t('{count} downloads', { count: active.length })
    if (total > 0) {
      stateText = t('{received} of {total}', { received: formatBytes(received, currentLocale()), total: formatBytes(total, currentLocale()) })
      progress = Math.max(0, Math.min(100, (received / total) * 100))
    } else {
      stateText = formatBytes(received, currentLocale())
    }
  }
  return (
    <div className="download-bar" data-testid="download-bar" data-part="download-bar">
      <div className="download-bar-main">
        <span className="download-bar-icon">{icon}</span>
        <button
          type="button"
          className="download-bar-info"
          title={withShortcutTitle(t('Show downloads'), shortcutForCommand(view, 'downloads.togglePanel'))}
          onClick={() => void invoke('downloads.togglePanel')}
        >
          <span className="download-bar-title">{title}</span>
          <span className="download-bar-state" title={tooltip}>
            {stateText}
          </span>
        </button>
      </div>
      <ProgressBar percent={progress} />
    </div>
  )
}

function recentTerminalBar(view: ViewState, now: number, dismissed: string[], dismiss: (id: string) => void) {
  let latest: DownloadItemView | null = null
  for (const item of view.downloads) {
    if (dismissed.includes(item.id)) {
      continue
    }
    let eligible = false
    if (item.state === 'completed') {
      if (item.endedAt !== null && now - item.endedAt <= FINISHED_VISIBLE_MS) {
        eligible = true
      }
    } else if (item.state === 'interrupted') {
      eligible = true
    }
    if (!eligible) {
      continue
    }
    if (!latest) {
      latest = item
      continue
    }
    let candidateEndedAt = item.endedAt
    if (candidateEndedAt === null) {
      candidateEndedAt = 0
    }
    let latestEndedAt = latest.endedAt
    if (latestEndedAt === null) {
      latestEndedAt = 0
    }
    if (candidateEndedAt > latestEndedAt) {
      latest = item
    }
  }
  if (!latest) {
    return null
  }
  const folder = folderNameFromPath(latest.path)
  let stateText = t('Saved to {folder}', { folder })
  if (latest.state === 'interrupted') {
    stateText = t('Download failed')
  }
  return (
    <div className="download-bar" data-testid="download-bar" data-part="download-bar">
      <div className="download-bar-main">
        <span className="download-bar-icon">{itemIcon(latest, 24)}</span>
        <button
          type="button"
          className="download-bar-info"
          title={withShortcutTitle(t('Show downloads'), shortcutForCommand(view, 'downloads.togglePanel'))}
          onClick={() => void invoke('downloads.togglePanel')}
        >
          <span className="download-bar-title">{latest.filename}</span>
          <span className="download-bar-state" title={latest.path}>
            {stateText}
          </span>
        </button>
        <div className="download-bar-actions">
          <IconButton
            small
            icon="reveal"
            label={t('Show in {fileManager}', { fileManager: currentPlatformCopy().fileManager })}
            onClick={() => void invoke('downloads.reveal', { id: latest.id })}
          />
          <IconButton small icon="close" label={t('Dismiss')} onClick={() => dismiss(latest.id)} />
        </div>
      </div>
    </div>
  )
}

export function DownloadBar({ view }: Props) {
  const [now, setNow] = useState(() => Date.now())
  const [dismissed, setDismissed] = useState<string[]>([])

  useEffect(() => {
    let latestEndedAt = 0
    for (const item of view.downloads) {
      if (item.state === 'completed' && item.endedAt !== null && item.endedAt > latestEndedAt) {
        latestEndedAt = item.endedAt
      }
    }
    if (latestEndedAt === 0) {
      return
    }
    const remaining = latestEndedAt + FINISHED_VISIBLE_MS - Date.now()
    if (remaining <= 0) {
      return
    }
    const timer = setTimeout(() => setNow(Date.now()), remaining)
    return () => clearTimeout(timer)
  }, [view.downloads])

  const hasActive = view.downloads.some(isActive)
  if (hasActive) {
    return activeBar(view)
  }
  const dismiss = (id: string) => {
    setDismissed((ids) => {
      if (ids.includes(id)) {
        return ids
      }
      return [...ids, id]
    })
  }
  return recentTerminalBar(view, now, dismissed, dismiss)
}

function useLandingDownload(items: DownloadItemView[]) {
  const [since] = useState(() => Date.now())
  const [landing, setLanding] = useState<DownloadItemView | null>(null)
  const seen = useRef<Set<string>>(new Set())

  useEffect(() => {
    const [fresh] = newlyCompleted(seen.current, items, since)
    seen.current = completedIds(items)
    if (fresh) {
      setLanding((current) => current ?? fresh)
    }
  }, [items, since])

  return { landing, clearLanding: () => setLanding(null) }
}

export function DownloadsButton({ view }: Props) {
  const { landing, clearLanding } = useLandingDownload(view.downloads)
  let wrapClass = 'downloads-button-wrap'
  if (landing) {
    wrapClass += ' downloads-landing'
  }
  const active = view.downloads.filter(isActive)
  let progress = 0
  let total = 0
  for (const item of active) {
    total += item.totalBytes
    progress += item.receivedBytes
  }
  let percent = 0
  if (total > 0) {
    percent = Math.round((progress / total) * 100)
  }
  return (
    <span className={wrapClass}>
      <IconButton
        icon="download"
        label={t('Downloads')}
        title={withShortcutTitle(t('Downloads'), shortcutForCommand(view, 'downloads.togglePanel'))}
        onClick={() => void invoke('downloads.togglePanel')}
      />
      {active.length > 0 && (
        <span className="downloads-ring">
          <ProgressRing percent={percent} size={28} />
        </span>
      )}
      {landing && (
        <span key={landing.id} className="downloads-drop" aria-hidden="true" onAnimationEnd={clearLanding}>
          {itemIcon(landing, 16)}
        </span>
      )}
    </span>
  )
}
