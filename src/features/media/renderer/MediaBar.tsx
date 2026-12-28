import type { ViewState } from '@/shared/common/types'
import { invoke } from '@/shared/renderer/pola'
import { t } from '@/shared/renderer/i18n'
import { shortcutForCommand, withShortcutTitle } from '@/shared/renderer/platform'
import { IconButton } from '@/shared/renderer/ui/components'

interface Props {
  view: ViewState
}

export function MediaBar({ view }: Props) {
  const bar = view.mediaBar
  if (!bar) {
    return null
  }
  let image = bar.artwork || bar.favicon
  if (image && image.length <= 60 && !image.startsWith('http')) {
    image = ''
  }
  if (image && !image.startsWith('data:image/') && !image.startsWith('http') && !image.startsWith('blob:')) {
    image = ''
  }
  const title = bar.title || t('Now playing')
  let tooltip = title
  if (bar.artist) {
    tooltip += `\n${bar.artist}`
  }
  tooltip += `\n${t('Go to tab')}`
  return (
    <div className="media-bar" data-testid="media-bar" data-part="media-bar">
      <div className="media-main">
        {image ? <img className="media-art" src={image} alt="" /> : <div className="media-art media-art-fallback">♪</div>}
        <button type="button" className="media-info" title={tooltip} onClick={() => void invoke('tabs.activate', { tabId: bar.tabId })}>
          <span className="media-title">{title}</span>
          {bar.artist ? <span className="media-artist">{bar.artist}</span> : null}
        </button>
        <IconButton
          small
          className="media-dismiss"
          icon="close"
          label={t('Hide media bar')}
          onClick={() => void invoke('media.dismiss', { tabId: bar.tabId })}
        />
      </div>
      <div className="media-controls">
        <IconButton
          small
          className="media-mute"
          icon={bar.muted ? 'muted' : 'audio'}
          label={bar.muted ? t('Unmute') : t('Mute')}
          active={bar.muted}
          onClick={() => void invoke('media.muteToggle', { tabId: bar.tabId })}
        />
        <div className="media-transport">
          {bar.canPrev ? (
            <IconButton small icon="prev" label={t('Previous')} onClick={() => void invoke('media.prev', { tabId: bar.tabId })} />
          ) : null}
          {bar.canPlayPause ? (
            <IconButton
              small
              className="media-play"
              icon={bar.playing ? 'pause' : 'play'}
              label={bar.playing ? t('Pause') : t('Play')}
              onClick={() => void invoke('media.playPause', { tabId: bar.tabId })}
            />
          ) : null}
          {bar.canNext ? (
            <IconButton small icon="next" label={t('Next')} onClick={() => void invoke('media.next', { tabId: bar.tabId })} />
          ) : null}
        </div>
        {bar.hasVideo ? (
          <IconButton
            small
            className="media-pip"
            icon="pip"
            label={t('Picture-in-Picture')}
            title={withShortcutTitle(t('Picture-in-Picture'), shortcutForCommand(view, 'media.pip'))}
            onClick={() => void invoke('media.pip', { tabId: bar.tabId })}
          />
        ) : null}
      </div>
    </div>
  )
}
