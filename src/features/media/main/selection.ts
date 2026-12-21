import type { MediaInfo } from '@/shared/common/types'

export interface MediaFrameSnapshot {
  info: MediaInfo
  updatedAt: number
  playingSince: number | null
}

export interface MediaTabSnapshot {
  tabId: string
  loaded: boolean
  active: boolean
  dismissedPlaybackAt: number | null
  audible: boolean
  audibleSince: number | null
  lastActiveAt: number
  frames: readonly MediaFrameSnapshot[]
}

export interface MediaBarCandidate {
  tabId: string
  info: MediaInfo
  playing: boolean
  startedAt: number
}

export function emptyMediaInfo(): MediaInfo {
  return {
    title: '',
    artist: '',
    artwork: '',
    playing: false,
    hasVideo: false,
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

function playingSinceValue(frame: MediaFrameSnapshot): number {
  if (frame.playingSince !== null) {
    return frame.playingSince
  }
  return 0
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
  const candidateSince = playingSinceValue(candidate)
  const currentSince = playingSinceValue(current)
  if (candidateSince !== currentSince) {
    return candidateSince > currentSince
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

function candidateForTab(tab: MediaTabSnapshot): MediaBarCandidate | null {
  const frame = pickFrameState(tab.frames)
  if (frame) {
    if (!frame.info.playing) {
      return null
    }
    let startedAt = frame.updatedAt
    if (frame.playingSince !== null) {
      startedAt = frame.playingSince
    }
    return {
      tabId: tab.tabId,
      info: frame.info,
      playing: true,
      startedAt
    }
  }
  if (!tab.audible) {
    return null
  }
  let startedAt = tab.lastActiveAt
  if (tab.audibleSince !== null) {
    startedAt = tab.audibleSince
  }
  return {
    tabId: tab.tabId,
    info: emptyMediaInfo(),
    playing: true,
    startedAt
  }
}

export function playbackStartedAt(tab: MediaTabSnapshot): number | null {
  const candidate = candidateForTab(tab)
  if (!candidate) {
    return null
  }
  return candidate.startedAt
}

export function selectMediaBarTab(tabs: readonly MediaTabSnapshot[]): MediaBarCandidate | null {
  let best: MediaBarCandidate | null = null
  let bestLastActive = -1
  for (const tab of tabs) {
    if (!tab.loaded || tab.active) {
      continue
    }
    const candidate = candidateForTab(tab)
    if (!candidate) {
      continue
    }
    if (tab.dismissedPlaybackAt !== null && tab.dismissedPlaybackAt === candidate.startedAt) {
      continue
    }
    const isNewer = best === null || candidate.startedAt > best.startedAt
    const isSamePlayback = best !== null && candidate.startedAt === best.startedAt && tab.lastActiveAt > bestLastActive
    if (isNewer || isSamePlayback) {
      best = candidate
      bestLastActive = tab.lastActiveAt
    }
  }
  return best
}
