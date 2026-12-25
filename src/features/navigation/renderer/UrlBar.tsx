import type { ReactNode } from 'react'
import { isPrivateProfileId } from '@/shared/common/profiles'
import { displayUrl } from '@/shared/common/url'
import type { ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { shortcutForCommand } from '@/shared/renderer/platform'
import { IconButton } from '@/shared/renderer/ui/components'
import { Icon } from '@/shared/renderer/ui/Icon'
import { CopyAddressButton } from './CopyAddressButton'

interface Props {
  view: ViewState
}

export function UrlBar({ view }: Props) {
  const previewTabId = view.linkPreview?.previewTabId ?? null
  const activeTab = previewTabId ? view.tabs[previewTabId] : view.activeTabId ? view.tabs[view.activeTabId] : null
  const activeRecord = activeTab ? activeTab.record : null
  const chipProfileId = activeRecord ? activeRecord.profileId : ''
  const privateTab = isPrivateProfileId(chipProfileId)
  const currentProfile = view.profiles.find((profile) => profile.id === chipProfileId) ?? null
  let chipEmoji = '🏠'
  let chipName = t('Profile')
  if (currentProfile) {
    chipEmoji = currentProfile.emoji
    chipName = currentProfile.name
  }
  if (privateTab) {
    chipName = t('Private')
  }

  const openProfileMenu = () => {
    if (!activeRecord || privateTab) {
      return
    }
    void invoke('navigation.profileMenu', {
      mode: 'edit',
      profileId: chipProfileId,
      tabId: activeRecord.id
    })
  }

  const openNewTab = () => {
    void invoke('navigation.focusUrl')
  }

  const newTabShortcut = shortcutForCommand(view, 'tabs.new')
  let inputValue = ''
  let placeholder = newTabShortcut ? t('Press {shortcut} to open a tab', { shortcut: newTabShortcut }) : t('Open a tab')
  if (activeRecord) {
    inputValue = displayUrl(activeRecord.url)
    placeholder = t('Search or enter address')
  }

  let profileChipClass = 'profile-chip ui-chip'
  if (privateTab) {
    profileChipClass += ' private'
  }
  let profileChipLabel = t('Reopen this tab in another profile')
  let profileChipTitle = t('Reopen this tab in another profile')
  let profileEmojiNode: ReactNode = chipEmoji
  if (privateTab) {
    profileChipLabel = t('Private browsing tab')
    profileChipTitle = t('Private browsing')
    profileEmojiNode = <Icon name="private" size={14} />
  }

  const reader = view.reader
  const readerShown = Boolean(activeRecord && (reader?.available || reader?.open))
  let readerLabel = t('Reading view')
  if (reader?.open) {
    readerLabel = t('Exit reading view')
  }
  const readerShortcut = shortcutForCommand(view, 'reader.toggle')
  let readerTitle = readerLabel
  if (readerShortcut) {
    readerTitle = `${readerLabel} (${readerShortcut})`
  }

  return (
    <div className="url-bar" data-part="url-bar">
      <input
        className="url-input"
        aria-label={t('Address field')}
        aria-haspopup="dialog"
        readOnly
        spellCheck={false}
        placeholder={placeholder}
        value={inputValue}
        onClick={openNewTab}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            openNewTab()
          }
        }}
      />
      {activeRecord?.url ? <CopyAddressButton view={view} /> : null}
      {readerShown ? (
        <IconButton
          icon="reader"
          label={readerLabel}
          title={readerTitle}
          active={reader?.open}
          small
          className="url-reader"
          onClick={() => void invoke('reader.toggle')}
        />
      ) : null}
      {activeRecord ? (
        <button
          type="button"
          className={profileChipClass}
          data-testid="profile-chip"
          aria-label={profileChipLabel}
          title={profileChipTitle}
          onMouseDown={(event) => event.preventDefault()}
          onClick={openProfileMenu}
        >
          <span className="profile-emoji" aria-hidden="true">
            {profileEmojiNode}
          </span>
          <span className="profile-chip-name">{chipName}</span>
        </button>
      ) : null}
    </div>
  )
}

export function NavButtons({ view }: Props) {
  const previewTabId = view.linkPreview?.previewTabId ?? null
  const activeTab = previewTabId ? view.tabs[previewTabId] : view.activeTabId ? view.tabs[view.activeTabId] : null
  const runtime = activeTab ? activeTab.runtime : null
  return (
    <>
      <IconButton
        icon="back"
        label={t('Back')}
        disabled={!runtime || !runtime.canGoBack}
        onClick={() => void invoke('tabs.back')}
      />
      <IconButton
        icon="forward"
        label={t('Forward')}
        disabled={!runtime || !runtime.canGoForward}
        onClick={() => void invoke('tabs.forward')}
      />
      <IconButton
        icon={runtime && runtime.loading ? 'stop' : 'reload'}
        label={runtime && runtime.loading ? t('Stop loading') : t('Reload')}
        disabled={!activeTab}
        onClick={() => void invoke(runtime && runtime.loading ? 'tabs.stop' : 'tabs.reload')}
      />
    </>
  )
}
