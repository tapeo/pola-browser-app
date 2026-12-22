import { desktopCapturer } from 'electron'
import type { Session, Streams } from 'electron'

import type { FeatureContext } from '@/shared/main/feature'

import { permissionsDriver } from './platform'

interface PickedSource {
  sourceId?: unknown
}

export function attachDisplayCapture(ctx: FeatureContext, profileSession: Session): void {
  profileSession.setDisplayMediaRequestHandler((request, callback) => {
    void ctx.commands
      .execute('siteSettings.pickSource', { audioRequested: request.audioRequested }, { source: 'ui' })
      .then(async (result) => {
        if (!result.ok) {
          callback(null)
          return
        }
        const picked = result.result as PickedSource | null
        let sourceId = ''
        if (picked && typeof picked.sourceId === 'string') {
          sourceId = picked.sourceId
        }
        if (!sourceId) {
          callback(null)
          return
        }
        let sources: Electron.DesktopCapturerSource[]
        try {
          sources = await desktopCapturer.getSources({ types: ['screen', 'window'] })
        } catch {
          callback(null)
          return
        }
        const source = sources.find((item) => item.id === sourceId)
        if (!source) {
          callback(null)
          return
        }
        const streams: Streams = { video: source }
        if (request.audioRequested && permissionsDriver.supportsDisplayAudio()) {
          streams.audio = 'loopback'
        }
        callback(streams)
      })
      .catch(() => {
        callback(null)
      })
  })
}
