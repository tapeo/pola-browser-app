import { describe, expect, it } from 'vitest'
import type { MediaInfo } from '@/shared/common/types'
import {
  emptyMediaInfo,
  isAudioOnly,
  pickFrameState,
  playbackCanOpenSession,
  sameMediaInfo,
  selectMediaBarTab,
  tabKeepsSession,
  tabPlayingWithSound,
  type MediaFrameSnapshot,
  type MediaSessionSnapshot,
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
    hasElement: true,
    hasMedia: true,
    sound: true,
    duration: 180,
    pictureInPicture: false,
    ...overrides
  }
}

function session(overrides: Partial<MediaSessionSnapshot> = {}): MediaSessionSnapshot {
  return {
    dismissed: false,
    activityAt: 100,
    visibleAfter: 0,
    ...overrides
  }
}

function tab(tabId: string, overrides: Partial<MediaTabSnapshot> = {}): MediaTabSnapshot {
  return {
    tabId,
    loaded: true,
    active: false,
    pictureInPicture: false,
    audible: true,
    lastActiveAt: 10,
    frames: [frame()],
    session: session(),
    ...overrides
  }
}

function pausedTab(tabId: string, overrides: Partial<MediaTabSnapshot> = {}): MediaTabSnapshot {
  return tab(tabId, {
    audible: false,
    frames: [frame({ info: mediaInfo({ playing: false }), sound: true })],
    ...overrides
  })
}

describe('sameMediaInfo', () => {
  it('compares every field', () => {
    expect(sameMediaInfo(mediaInfo(), mediaInfo())).toBe(true)
    expect(sameMediaInfo(mediaInfo(), mediaInfo({ artist: 'Artist' }))).toBe(false)
    expect(sameMediaInfo(mediaInfo(), mediaInfo({ playing: true }))).toBe(false)
    expect(sameMediaInfo(mediaInfo(), mediaInfo({ hasVideo: true }))).toBe(false)
    expect(sameMediaInfo(mediaInfo(), mediaInfo({ canPlayPause: true }))).toBe(false)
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

describe('session opening', () => {
  it('requires playing media with sound and actual audio', () => {
    expect(playbackCanOpenSession(tab('ok'))).toBe(true)
    const mutedAutoplay = tab('muted', {
      audible: false,
      frames: [frame({ sound: false })]
    })
    expect(playbackCanOpenSession(mutedAutoplay)).toBe(false)
    const silent = tab('silent', { audible: false, frames: [frame()] })
    expect(playbackCanOpenSession(silent)).toBe(false)
  })

  it('excludes short media but allows live streams', () => {
    expect(playbackCanOpenSession(tab('short', { frames: [frame({ duration: 2 })] }))).toBe(false)
    expect(playbackCanOpenSession(tab('three', { frames: [frame({ duration: 3 })] }))).toBe(false)
    expect(playbackCanOpenSession(tab('four', { frames: [frame({ duration: 4 })] }))).toBe(true)
    expect(playbackCanOpenSession(tab('live', { frames: [frame({ duration: null })] }))).toBe(true)
  })

  it('allows audible fallback when no media element exists', () => {
    const fallback = tab('audio', {
      audible: true,
      frames: [frame({ hasElement: false, hasMedia: false, info: mediaInfo({ playing: false }), sound: false })]
    })
    expect(tabPlayingWithSound(fallback)).toBe(true)
    expect(playbackCanOpenSession(fallback)).toBe(true)
  })
})

describe('isAudioOnly', () => {
  it('is true only when no frame has a media element', () => {
    const audioOnly = tab('audio', {
      frames: [frame({ hasElement: false, hasMedia: false, info: mediaInfo({ playing: false }) })]
    })
    expect(isAudioOnly(audioOnly)).toBe(true)
    expect(isAudioOnly(tab('media'))).toBe(false)
    const mixed = tab('mixed', {
      frames: [
        frame({ hasElement: false, hasMedia: false, info: mediaInfo({ playing: false }) }),
        frame()
      ]
    })
    expect(isAudioOnly(mixed)).toBe(false)
  })
})

describe('session lifecycle', () => {
  it('keeps the session while paused and between tracks but ends when media disappears', () => {
    expect(tabKeepsSession(pausedTab('paused'))).toBe(true)
    const removed = pausedTab('removed', {
      audible: false,
      frames: [frame({ hasElement: false, hasMedia: false, info: mediaInfo({ playing: false }), sound: false })]
    })
    expect(tabKeepsSession(removed)).toBe(false)
  })
})

describe('selectMediaBarTab', () => {
  it('keeps showing a paused tab that has an active session', () => {
    const candidate = selectMediaBarTab([pausedTab('media')], 1000)
    expect(candidate?.tabId).toBe('media')
    expect(candidate?.playing).toBe(false)
  })

  it('skips tabs without an active session even when they are playing', () => {
    expect(selectMediaBarTab([tab('media', { session: null })], 1000)).toBeNull()
  })

  it('hides the active tab, PiP tabs, unloaded tabs and dismissed sessions', () => {
    const active = tab('active', { active: true })
    const pip = tab('pip', { pictureInPicture: true })
    const unloaded = tab('unloaded', { loaded: false })
    const dismissed = tab('dismissed', { session: session({ dismissed: true }) })
    const playing = tab('playing')
    expect(selectMediaBarTab([active, pip, unloaded, dismissed, playing], 1000)?.tabId).toBe('playing')
  })

  it('waits for the tab-switch delay before showing a session', () => {
    const delayed = tab('media', { session: session({ visibleAfter: 1500 }) })
    expect(selectMediaBarTab([delayed], 1000)).toBeNull()
    expect(selectMediaBarTab([delayed], 1500)?.tabId).toBe('media')
  })

  it('keeps the same tab while periodic updates change and switches on newer activity', () => {
    const first = tab('first', {
      session: session({ activityAt: 500 }),
      lastActiveAt: 20,
      frames: [frame({ updatedAt: 900 })]
    })
    const second = tab('second', {
      session: session({ activityAt: 400 }),
      lastActiveAt: 30,
      frames: [frame({ updatedAt: 901 })]
    })
    expect(selectMediaBarTab([first, second], 1000)?.tabId).toBe('first')
    const firstAgain = tab('first', {
      session: session({ activityAt: 500 }),
      lastActiveAt: 20,
      frames: [frame({ updatedAt: 2000 })]
    })
    expect(selectMediaBarTab([firstAgain, second], 1000)?.tabId).toBe('first')
    const resumed = tab('second', { session: session({ activityAt: 600 }), lastActiveAt: 30 })
    expect(selectMediaBarTab([firstAgain, resumed], 1000)?.tabId).toBe('second')
  })

  it('keeps the session dismissed across pause and resume of the same playback', () => {
    const dismissed = tab('media', {
      session: session({ dismissed: true }),
      frames: [frame({ info: mediaInfo({ playing: false }) })]
    })
    expect(selectMediaBarTab([dismissed], 1000)).toBeNull()
    const resumed = tab('media', {
      session: session({ dismissed: true }),
      frames: [frame({ info: mediaInfo({ playing: true }) })]
    })
    expect(selectMediaBarTab([resumed], 1000)).toBeNull()
  })

  it('keeps playing stable across audible changes when canPlayPause is reported', () => {
    const silent = tab('media', {
      audible: false,
      frames: [frame({ hasElement: false, hasMedia: false, info: mediaInfo({ playing: true, canPlayPause: true }), sound: false })]
    })
    const loud = tab('media', {
      audible: true,
      frames: [frame({ hasElement: false, hasMedia: false, info: mediaInfo({ playing: true, canPlayPause: true }), sound: false })]
    })
    expect(selectMediaBarTab([silent], 1000)?.playing).toBe(true)
    expect(selectMediaBarTab([loud], 1000)?.playing).toBe(true)
  })

  it('uses the audible fallback for metadata-free sessions', () => {
    const fallback = tab('audio', {
      audible: true,
      frames: [frame({ hasElement: false, hasMedia: false, info: mediaInfo({ playing: false }), sound: false })]
    })
    const candidate = selectMediaBarTab([fallback], 1000)
    expect(candidate?.tabId).toBe('audio')
    expect(candidate?.playing).toBe(true)
  })
})
