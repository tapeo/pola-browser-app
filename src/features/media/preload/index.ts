import { ipcRenderer, webFrame } from 'electron'
import { MEDIA_SHIM } from './shim'

const PREFIX = 'POLA_MEDIA:'

let pending: Promise<void> | null = null

function ensureShim(): Promise<void> {
  if (!pending) {
    pending = webFrame.executeJavaScript(MEDIA_SHIM).then(
      () => undefined,
      () => undefined
    )
  }
  return pending
}

const skipFrame =
  location.protocol === 'about:' || location.protocol === 'chrome-extension:' || location.protocol === 'devtools:'

if (!skipFrame) {
  void ensureShim()
}

window.addEventListener('message', (event) => {
  const data = event.data
  if (typeof data !== 'string' || !data.startsWith(PREFIX)) {
    return
  }
  try {
    const payload = JSON.parse(data.slice(PREFIX.length)) as Record<string, unknown>
    ipcRenderer.send('pola:media:state', {
      title: typeof payload.title === 'string' ? payload.title.slice(0, 300) : '',
      artist: typeof payload.artist === 'string' ? payload.artist.slice(0, 200) : '',
      artwork: typeof payload.artwork === 'string' && payload.artwork.length < 2000 ? payload.artwork : '',
      playing: Boolean(payload.playing),
      hasVideo: Boolean(payload.hasVideo),
      canPlayPause: Boolean(payload.canPlayPause),
      canPrev: Boolean(payload.canPrev),
      canNext: Boolean(payload.canNext),
      hasElement: Boolean(payload.hasElement),
      hasMedia: Boolean(payload.hasMedia),
      sound: Boolean(payload.sound),
      duration: typeof payload.duration === 'number' && Number.isFinite(payload.duration) ? payload.duration : null,
      pictureInPicture: Boolean(payload.pictureInPicture)
    })
  } catch {
    return
  }
})

ipcRenderer.on('pola:media:cmd', (_event, command: unknown) => {
  if (typeof command !== 'string') {
    return
  }
  void ensureShim().then(() => {
    try {
      document.dispatchEvent(new CustomEvent('pola-media-cmd', { detail: command }))
    } catch {
      // ignore
    }
  })
})
