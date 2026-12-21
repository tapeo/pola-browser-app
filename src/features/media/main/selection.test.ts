import { describe, expect, it } from 'vitest'
import type { MediaInfo } from '@/shared/common/types'
import {
  emptyMediaInfo,
  pickFrameState,
  playbackStartedAt,
  sameMediaInfo,
  selectMediaBarTab,
  type MediaFrameSnapshot,
  type MediaTabSnapshot
} from './selection'

function mediaInfo(overrides: Partial<MediaInfo> = {}): MediaInfo {
  return {
    ...emptyMediaInfo(),
    title: 'Track',
    ...overrides
  }
}

function frame(overrides: Partial<MediaFrameSnapshot> = {}): MediaFrameSnapshot {
  return {
    info: mediaInfo({ playing: true }),
    updatedAt: 100,
    playingSince: 50,
    ...overrides
  }
}

function tab(tabId: string, overrides: Partial<MediaTabSnapshot> = {}): MediaTabSnapshot {
  return {
    tabId,
    loaded: true,
    active: false,
    dismissedPlaybackAt: null,
    audible: false,
    audibleSince: null,
    lastActiveAt: 10,
    frames: [],
    ...overrides
  }
}

describe('sameMediaInfo', () => {
  it('compares every field', () => {
    expect(sameMediaInfo(mediaInfo(), mediaInfo())).toBe(true)
    expect(sameMediaInfo(mediaInfo(), mediaInfo({ artist: 'Artist' }))).toBe(false)
    expect(sameMediaInfo(mediaInfo(), mediaInfo({ playing: true }))).toBe(false)
    expect(sameMediaInfo(mediaInfo(), mediaInfo({ hasVideo: true }))).toBe(false)
    expect(sameMediaInfo(mediaInfo(), mediaInfo({ canPrev: true }))).toBe(false)
    expect(sameMediaInfo(mediaInfo(), mediaInfo({ canNext: true }))).toBe(false)
    expect(sameMediaInfo(mediaInfo(), mediaInfo({ artwork: 'art' }))).toBe(false)
    expect(sameMediaInfo(mediaInfo(), mediaInfo({ title: 'Other' }))).toBe(false)
  })
})

describe('pickFrameState', () => {
  it('returns null without frames', () => {
    expect(pickFrameState([])).toBeNull()
  })

  it('prefers a playing frame over a paused video with metadata', () => {
    const pausedVideo = frame({
      info: mediaInfo({ playing: false, hasVideo: true, title: 'Video', artist: 'Author' }),
      updatedAt: 900
    })
    const playingAudio = frame({
      info: mediaInfo({ playing: true, title: 'Song' }),
      updatedAt: 100
    })
    expect(pickFrameState([pausedVideo, playingAudio])?.info.title).toBe('Song')
  })

  it('prefers richer metadata and then updatedAt', () => {
    const sparse = frame({ info: mediaInfo({ title: 'Song' }), updatedAt: 500 })
    const rich = frame({ info: mediaInfo({ title: 'Song', artist: 'Artist', artwork: 'art' }), updatedAt: 100 })
    expect(pickFrameState([sparse, rich])?.info.artist).toBe('Artist')
    const older = frame({ info: mediaInfo({ title: 'Song' }), updatedAt: 100 })
    const newer = frame({ info: mediaInfo({ title: 'Song' }), updatedAt: 200 })
    expect(pickFrameState([older, newer])?.updatedAt).toBe(200)
  })
})

describe('selectMediaBarTab', () => {
  it('shows a playing media tab even when it is muted or silent', () => {
    const playing = tab('media', { frames: [frame()], audible: false })
    const candidate = selectMediaBarTab([playing])
    expect(candidate?.tabId).toBe('media')
    expect(candidate?.playing).toBe(true)
  })

  it('does not hide a playing media tab when audio drops in and out', () => {
    const silent = tab('media', { frames: [frame()], audible: false })
    const audible = tab('media', { frames: [frame()], audible: true, audibleSince: 200 })
    expect(selectMediaBarTab([silent])?.tabId).toBe('media')
    expect(selectMediaBarTab([audible])?.tabId).toBe('media')
  })

  it('skips a paused media tab even if the runtime still reports sound', () => {
    const paused = tab('media', {
      frames: [frame({ info: mediaInfo({ playing: false }), playingSince: null })],
      audible: true,
      audibleSince: 200
    })
    expect(selectMediaBarTab([paused])).toBeNull()
  })

  it('falls back to audible when no media frame has reported', () => {
    const audible = tab('audio', { audible: true, audibleSince: 300, lastActiveAt: 10 })
    const candidate = selectMediaBarTab([audible])
    expect(candidate?.tabId).toBe('audio')
    expect(candidate?.startedAt).toBe(300)
  })

  it('skips active, dismissed, unloaded and non-playing tabs', () => {
    const active = tab('active', { active: true, frames: [frame()] })
    const dismissed = tab('dismissed', { dismissedPlaybackAt: 50, frames: [frame()] })
    const unloaded = tab('unloaded', { loaded: false, frames: [frame()] })
    const paused = tab('paused', { frames: [frame({ info: mediaInfo({ playing: false }), playingSince: null })] })
    const playing = tab('playing', { frames: [frame()] })
    expect(selectMediaBarTab([active, dismissed, unloaded, paused, playing])?.tabId).toBe('playing')
  })

  it('keeps the same tab while playback timestamps and periodic updates change', () => {
    const first = tab('first', {
      frames: [frame({ playingSince: 500, updatedAt: 900 })],
      lastActiveAt: 20
    })
    const second = tab('second', {
      frames: [frame({ playingSince: 400, updatedAt: 901 })],
      lastActiveAt: 30
    })
    expect(selectMediaBarTab([first, second])?.tabId).toBe('first')
    const firstAgain = tab('first', {
      frames: [frame({ playingSince: 500, updatedAt: 2000 })],
      lastActiveAt: 20
    })
    expect(selectMediaBarTab([firstAgain, second])?.tabId).toBe('first')
  })

  it('switches to a tab that starts a newer playback', () => {
    const first = tab('first', { frames: [frame({ playingSince: 300 })] })
    const second = tab('second', { frames: [frame({ playingSince: 600 })] })
    expect(selectMediaBarTab([first, second])?.tabId).toBe('second')
  })

  it('hides only the dismissed playback and shows a later one', () => {
    const dismissed = tab('media', { frames: [frame({ playingSince: 500 })], dismissedPlaybackAt: 500 })
    expect(selectMediaBarTab([dismissed])).toBeNull()
    const restarted = tab('media', { frames: [frame({ playingSince: 900 })], dismissedPlaybackAt: 500 })
    expect(selectMediaBarTab([restarted])?.tabId).toBe('media')
  })

  it('reports the playback start used to dismiss the bar', () => {
    const media = tab('media', { frames: [frame({ playingSince: 500 })] })
    expect(playbackStartedAt(media)).toBe(500)
    const audible = tab('audio', { audible: true, audibleSince: 700, lastActiveAt: 10 })
    expect(playbackStartedAt(audible)).toBe(700)
    const paused = tab('paused', { frames: [frame({ info: mediaInfo({ playing: false }), playingSince: null })] })
    expect(playbackStartedAt(paused)).toBeNull()
  })
})
