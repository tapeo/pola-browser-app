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
  return (
    <div className="media-bar" data-testid="media-bar" data-part="media-bar">
      {image ? <img className="media-art" src={image} alt="" /> : <div className="media-art media-art-fallback">♪</div>}
      <button type="button" className="media-info" title={t('Go to tab')} onClick={() => void invoke('tabs.activate', { tabId: bar.tabId })}>
        <span className="media-title">{bar.title || t('Now playing')}</span>
        {bar.artist ? <span className="media-artist">{bar.artist}</span> : null}
      </button>
      <div className="media-controls">
        {bar.canPrev ? (
          <IconButton small icon="prev" label={t('Previous')} onClick={() => void invoke('media.prev', { tabId: bar.tabId })} />
        ) : null}
        <IconButton
          small
          icon={bar.playing ? 'pause' : 'play'}
          label={bar.playing ? t('Pause') : t('Play')}
          onClick={() => void invoke('media.playPause', { tabId: bar.tabId })}
        />
        {bar.canNext ? (
          <IconButton small icon="next" label={t('Next')} onClick={() => void invoke('media.next', { tabId: bar.tabId })} />
        ) : null}
        <IconButton
          small
          icon={bar.muted ? 'muted' : 'audio'}
          label={bar.muted ? t('Unmute') : t('Mute')}
          active={bar.muted}
          onClick={() => void invoke('media.muteToggle', { tabId: bar.tabId })}
        />
        {bar.hasVideo ? (
          <IconButton
            small
            icon="pip"
            label={t('Picture-in-Picture')}
            title={withShortcutTitle(t('Picture-in-Picture'), shortcutForCommand(view, 'media.pip'))}
            onClick={() => void invoke('media.pip', { tabId: bar.tabId })}
          />
        ) : null}
        <IconButton small icon="close" label={t('Hide media bar')} onClick={() => void invoke('media.dismiss', { tabId: bar.tabId })} />
      </div>
    </div>
  )
}
