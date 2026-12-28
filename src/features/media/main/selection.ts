import type { MediaInfo } from '@/shared/common/types'

const MIN_MEDIA_DURATION_SECONDS = 3

export interface MediaFrameSnapshot {
  info: MediaInfo
  updatedAt: number
  hasElement: boolean
  hasMedia: boolean
  sound: boolean
  duration: number | null
  pictureInPicture: boolean
}

export interface MediaSessionSnapshot {
  dismissed: boolean
  activityAt: number
  visibleAfter: number
}

export interface MediaTabSnapshot {
  tabId: string
  loaded: boolean
  active: boolean
  pictureInPicture: boolean
  audible: boolean
  lastActiveAt: number
  frames: readonly MediaFrameSnapshot[]
  session: MediaSessionSnapshot | null
}

export interface MediaBarCandidate {
  tabId: string
  info: MediaInfo
  playing: boolean
  activityAt: number
}

export function emptyMediaInfo(): MediaInfo {
  return {
    title: '',
    artist: '',
    artwork: '',
    playing: false,
    hasVideo: false,
    canPlayPause: false,
    canPrev: false,
    canNext: false
  }
}

export function sameMediaInfo(left: MediaInfo, right: MediaInfo): boolean {
  return (
    left.title === right.title &&
    left.artist === right.artist &&
    left.artwork === right.artwork &&
    left.playing === right.playing &&
    left.hasVideo === right.hasVideo &&
    left.canPlayPause === right.canPlayPause &&
    left.canPrev === right.canPrev &&
    left.canNext === right.canNext
  )
}

function metadataScore(info: MediaInfo): number {
  let score = 0
  if (info.title !== '') {
    score += 1
  }
  if (info.artist !== '') {
    score += 1
  }
  if (info.artwork !== '') {
    score += 1
  }
  return score
}

function isBetterFrame(candidate: MediaFrameSnapshot, current: MediaFrameSnapshot): boolean {
  if (candidate.info.playing !== current.info.playing) {
    return candidate.info.playing
  }
  const candidateMetadata = metadataScore(candidate.info)
  const currentMetadata = metadataScore(current.info)
  if (candidateMetadata !== currentMetadata) {
    return candidateMetadata > currentMetadata
  }
  if (candidate.info.hasVideo !== current.info.hasVideo) {
    return candidate.info.hasVideo
  }
  return candidate.updatedAt > current.updatedAt
}

export function pickFrameState<T extends MediaFrameSnapshot>(frames: readonly T[]): T | null {
  let best: T | null = null
  for (const frame of frames) {
    if (!best || isBetterFrame(frame, best)) {
      best = frame
    }
  }
  return best
}

function isShortMedia(duration: number | null): boolean {
  if (duration === null) {
    return false
  }
  if (duration <= 0) {
    return false
  }
  return duration <= MIN_MEDIA_DURATION_SECONDS
}

export function tabPlayingWithSound(tab: MediaTabSnapshot): boolean {
  const frame = pickFrameState(tab.frames)
  if (frame && frame.hasElement) {
    if (!frame.info.playing || !frame.sound) {
      return false
    }
    return tab.audible
  }
  return tab.audible
}

export function playbackCanOpenSession(tab: MediaTabSnapshot): boolean {
  if (!tabPlayingWithSound(tab)) {
    return false
  }
  const frame = pickFrameState(tab.frames)
  if (!frame || !frame.hasElement) {
    return true
  }
  return !isShortMedia(frame.duration)
}

export function isAudioOnly(tab: MediaTabSnapshot): boolean {
  return !tab.frames.some((frame) => frame.hasElement)
}

export function tabKeepsSession(tab: MediaTabSnapshot): boolean {
  if (tab.audible) {
    return true
  }
  for (const frame of tab.frames) {
    if (frame.hasMedia) {
      return true
    }
  }
  return false
}

export function selectMediaBarTab(tabs: readonly MediaTabSnapshot[], now: number = Date.now()): MediaBarCandidate | null {
  let best: MediaBarCandidate | null = null
  let bestLastActive = -1
  for (const tab of tabs) {
    if (!tab.loaded || tab.active || tab.pictureInPicture) {
      continue
    }
    const session = tab.session
    if (!session || session.dismissed || session.visibleAfter > now) {
      continue
    }
    const frame = pickFrameState(tab.frames)
    let info = emptyMediaInfo()
    if (frame) {
      info = frame.info
    }
    let playing = false
    if (frame && (frame.hasElement || frame.info.canPlayPause)) {
      playing = frame.info.playing
    } else if (tab.audible) {
      playing = true
    }
    const candidate: MediaBarCandidate = {
      tabId: tab.tabId,
      info,
      playing,
      activityAt: session.activityAt
    }
    const isNewer = best === null || candidate.activityAt > best.activityAt
    const isSameActivity = best !== null && candidate.activityAt === best.activityAt && tab.lastActiveAt > bestLastActive
    if (isNewer || isSameActivity) {
      best = candidate
      bestLastActive = tab.lastActiveAt
    }
  }
  return best
}
