import { profileLabel } from '@/shared/common/profiles'
import type { Profile, TabView, ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { IconButton } from '@/shared/renderer/ui/components'
import { Icon } from '@/shared/renderer/ui/Icon'

export function tabProfile(view: ViewState, tab: TabView): Profile | undefined {
  return view.profiles.find((item) => item.id === tab.record.profileId)
}

interface ProfileEmojiProps {
  profile: Profile | undefined
  show: boolean
}

export function TabProfileEmoji({ profile, show }: ProfileEmojiProps) {
  if (!show || !profile) {
    return null
  }
  return (
    <span className="profile-badge" role="img" aria-label={t('{name} profile', { name: profile.name })} title={profileLabel(profile)}>
      {profile.emoji}
    </span>
  )
}

interface AudioBadgeProps {
  view: ViewState
  tab: TabView
  variant: 'row' | 'tile'
}

export function TabAudioBadge({ view, tab, variant }: AudioBadgeProps) {
  const audible = tab.runtime.audible
  const muted = Boolean(view.mutedTabs[tab.record.id])
  if (!audible && !muted) {
    return null
  }
  let icon: 'audio' | 'muted' = 'audio'
  let label = t('Mute')
  if (muted) {
    icon = 'muted'
    label = t('Unmute')
  }
  const toggle = () => void invoke('media.muteToggle', { tabId: tab.record.id })
  if (variant === 'tile') {
    return (
      <button
        type="button"
        className={muted ? 'essential-audio muted' : 'essential-audio'}
        aria-label={label}
        title={label}
        tabIndex={-1}
        onClick={(event) => {
          event.stopPropagation()
          toggle()
        }}
      >
        <Icon name={icon} size={10} />
      </button>
    )
  }
  return (
    <span
      className={muted ? 'tab-audio muted' : 'tab-audio'}
      onClick={(event) => {
        event.stopPropagation()
      }}
    >
      <IconButton small icon={icon} label={label} onClick={toggle} />
    </span>
  )
}
