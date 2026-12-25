import { profileLabel } from '@/shared/common/profiles'
import type { Profile, TabBadgeView, TabView, ViewState } from '@/shared/common/types'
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

function AudioGlyph({ muted, size }: { muted: boolean; size: number }) {
  if (muted) {
    return <Icon name="muted" size={size} />
  }
  return (
    <>
      <span className="audio-bars" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <Icon name="audio" size={size} className="audio-icon" />
    </>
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
  let label = t('Mute')
  if (muted) {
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
        <AudioGlyph muted={muted} size={10} />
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
      <IconButton small icon="audio" label={label} onClick={toggle}>
        <AudioGlyph muted={muted} size={14} />
      </IconButton>
    </span>
  )
}

interface CountBadgeProps {
  badge: TabBadgeView | undefined
  variant: 'row' | 'tile'
}

const MAX_SHOWN_COUNT = 99

export function tabBadge(view: ViewState, tab: TabView): TabBadgeView | undefined {
  return view.tabBadges?.[tab.record.id]
}

export function badgeText(count: number): string {
  if (count > MAX_SHOWN_COUNT) {
    return `${MAX_SHOWN_COUNT}+`
  }
  return String(count)
}

export function TabCountBadge({ badge, variant }: CountBadgeProps) {
  if (!badge) {
    return null
  }
  let className = 'tab-count-badge'
  if (variant === 'tile') {
    className += ' tab-count-badge-tile'
  }
  if (badge.count === null) {
    return <span className={`${className} tab-count-badge-dot`} role="img" aria-label={t('Unread')} title={t('Unread')} />
  }
  const label = t('{count} unread', { count: badge.count })
  return (
    <span className={className} role="img" aria-label={label} title={label}>
      {badgeText(badge.count)}
    </span>
  )
}
