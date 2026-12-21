import type { ReactNode } from 'react'
import { tildifyPath } from '@/shared/common/format'
import { isPrivateProfileId, profileLabel } from '@/shared/common/profiles'
import type { DownloadItemView, ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { currentLocale, t } from '@/shared/renderer/i18n'
import { currentPlatformCopy } from '@/shared/renderer/platform'
import { Button, IconButton, ProgressBar, SectionHeader } from '@/shared/renderer/ui/components'
import { Icon } from '@/shared/renderer/ui/Icon'
import { isActive, progressPercent } from './downloadItem'
import { downloadMetaParts, groupDownloads, summaryText } from './downloadModel'
import type { DownloadBucket } from './downloadModel'

interface Props {
  view: ViewState
}

interface RowProps {
  item: DownloadItemView
  view: ViewState
  bucket: DownloadBucket
  now: number
}

function stopEvent(event: { stopPropagation: () => void }) {
  event.stopPropagation()
}

function DownloadRow({ item, view, bucket, now }: RowProps) {
  const active = isActive(item)
  const completed = item.state === 'completed'
  const profile = view.profiles.find((profileItem) => profileItem.id === item.profileId)
  const isPrivate = isPrivateProfileId(item.profileId)
  const showProfile = (view.profiles.length > 1 && Boolean(profile)) || isPrivate
  const parts = downloadMetaParts(item, view.settings.downloadDir, bucket, now, currentLocale())

  let rowAction: (() => void) | undefined = undefined
  if (completed) {
    rowAction = () => void invoke('downloads.open', { id: item.id })
  }
  let profileBadge: ReactNode = null
  if (isPrivate) {
    profileBadge = (
      <span className="profile-badge private-badge" role="img" aria-label={t('Private browsing')} title={t('Private browsing')}>
        <Icon name="private" size={12} />
      </span>
    )
  } else if (showProfile && profile) {
    profileBadge = (
      <span
        className="profile-badge"
        role="img"
        aria-label={t('{name} profile', { name: profile.name })}
        title={profileLabel(profile)}
      >
        {profile.emoji}
      </span>
    )
  }

  return (
    <div
      className={`download-row is-${item.state}`}
      data-testid="download-row"
      data-part="download-row"
      onDoubleClick={rowAction}
    >
      <span className={item.icon ? 'download-icon' : 'download-icon download-icon-fallback'}>
        {item.icon ? <img src={item.icon} alt="" draggable={false} /> : <Icon name="file" size={20} />}
      </span>
      <div className="download-text">
        {completed ? (
          <button
            type="button"
            className="download-name is-openable"
            title={item.path}
            aria-label={t('Open {filename}', { filename: item.filename })}
            onClick={() => void invoke('downloads.open', { id: item.id })}
          >
            {item.filename}
          </button>
        ) : (
          <span className="download-name" title={item.path}>
            {item.filename}
          </span>
        )}
        {active && (
          <div className="download-progress">
            <ProgressBar
              percent={progressPercent(item)}
              paused={item.state === 'paused'}
              indeterminate={item.state === 'progressing' && item.totalBytes <= 0}
              label={t('Download progress for {filename}', { filename: item.filename })}
            />
          </div>
        )}
        <div className="download-state">
          {profileBadge}
          <span className="download-meta">
            {parts.map((part, index) => (
              <span key={`${part.text}-${index}`}>
                {index > 0 ? <span className="download-meta-sep"> · </span> : null}
                {part.tone === 'error' ? (
                  <span className="download-status-error">
                    {part.icon === 'warning' ? <Icon name="warning" size={12} /> : null}
                    {part.text}
                  </span>
                ) : (
                  part.text
                )}
              </span>
            ))}
          </span>
        </div>
      </div>
      <div
        className="download-actions"
        onClick={stopEvent}
        onDoubleClick={stopEvent}
      >
        {item.state === 'progressing' && (
          <IconButton
            small
            icon="pause"
            label={t('Pause')}
            onClick={() => void invoke('downloads.pause', { id: item.id })}
          />
        )}
        {item.state === 'paused' && (
          <IconButton
            small
            icon="play"
            label={t('Resume')}
            onClick={() => void invoke('downloads.resume', { id: item.id })}
          />
        )}
        {active && (
          <IconButton
            small
            icon="close"
            label={t('Cancel download')}
            onClick={() => void invoke('downloads.cancel', { id: item.id })}
          />
        )}
        {completed && (
          <IconButton
            small
            icon="reveal"
            label={t('Show in {fileManager}', { fileManager: currentPlatformCopy().fileManager })}
            className="download-action-primary"
            onClick={() => void invoke('downloads.reveal', { id: item.id })}
          />
        )}
        {completed || item.state === 'cancelled' || item.state === 'interrupted' ? (
          <IconButton
            small
            icon="remove"
            label={t('Remove from list')}
            className="download-action-secondary"
            onClick={() => void invoke('downloads.remove', { id: item.id })}
          />
        ) : null}
      </div>
    </div>
  )
}

export function DownloadsWindow({ view }: Props) {
  const items = view.downloads
  const now = Date.now()
  const summary = summaryText(items, currentLocale())
  const finished = items.filter((item) => !isActive(item))
  const canClear = finished.length > 0
  const downloadDir = view.settings.downloadDir
  const displayDir = tildifyPath(downloadDir, view.homeDir)
  const sections = groupDownloads(items, now, currentLocale())

  return (
    <div className="downloads-root">
      <header className="downloads-toolbar" data-region="downloads-toolbar">
        <div className="downloads-heading">
          <h1 className="downloads-title">{t('Downloads')}</h1>
          {summary && <span className="downloads-summary">{summary}</span>}
        </div>
        {items.length > 0 ? (
          <Button
            variant="plain"
            small
            disabled={!canClear}
            title={canClear ? t('Remove finished downloads from the list') : t('No finished downloads to clear')}
            onClick={() => void invoke('downloads.clear')}
          >
            {t('Clear list')}
          </Button>
        ) : null}
      </header>
      <main className="downloads-content" data-region="downloads-content">
        {items.length === 0 ? (
          <div className="downloads-empty">
            <span className="downloads-empty-icon">
              <Icon name="download" size={20} />
            </span>
            <span className="downloads-empty-title">{t('No downloads')}</span>
            <span className="downloads-empty-hint">{t('Files you download appear here.')}</span>
          </div>
        ) : (
          <div className="downloads-sections">
            {sections.map((section) => (
              <div key={section.bucket} className="downloads-section">
                <SectionHeader>{section.title}</SectionHeader>
                <div className="downloads-group">
                  {section.items.map((item) => (
                    <DownloadRow key={item.id} item={item} view={view} bucket={section.bucket} now={now} />
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
      <footer className="downloads-footer" data-region="downloads-footer">
        <div className="downloads-footer-location">
          <Icon name="folder" size={14} />
          <span className="downloads-footer-path" title={downloadDir}>
            {t('Saving to {path}', { path: displayDir })}
          </span>
        </div>
        <Button small onClick={() => void invoke('downloads.openFolder')}>
          {t('Open folder')}
        </Button>
      </footer>
    </div>
  )
}
