import type { BadgeMessage } from '../shared/contract'
import { parseTitleCount } from './title-count'

// A title count that disappears is kept this long, so titles that blink between "(3) Chat" and
// "Chat" do not flicker the badge.
export const TITLE_CLEAR_DELAY_MS = 2000

export interface BadgeState {
  // Number passed to navigator.setAppBadge(n).
  apiCount: number | null
  // navigator.setAppBadge() without a number.
  apiDot: boolean
  // Number read from the page title.
  titleCount: number | null
  // The first title of a page never counts: "(500) Days of Summer" is not 500 unread items.
  titleSeen: boolean
  // Notifications received while the tab was out of view.
  notifications: number
  notificationTags: string[]
}

// A resolved badge. `count: null` is the dot.
export interface BadgeDisplay {
  count: number | null
}

export type TitleEffect = 'none' | 'schedule-clear' | 'cancel-clear'

export function emptyBadgeState(): BadgeState {
  return {
    apiCount: null,
    apiDot: false,
    titleCount: null,
    titleSeen: false,
    notifications: 0,
    notificationTags: []
  }
}

// Priority: setAppBadge(n), title number, setAppBadge() dot, then notifications, which only count
// for sites that use none of the other sources.
export function resolveBadge(state: BadgeState): BadgeDisplay | null {
  if (state.apiCount !== null) {
    return { count: state.apiCount }
  }
  if (state.titleCount !== null) {
    return { count: state.titleCount }
  }
  if (state.apiDot) {
    return { count: null }
  }
  if (state.notifications > 0) {
    return { count: state.notifications }
  }
  return null
}

export function applyApiBadge(state: BadgeState, message: BadgeMessage): BadgeState {
  if (message.kind === 'clear') {
    return { ...state, apiCount: null, apiDot: false }
  }
  if (message.count === null) {
    return { ...state, apiCount: null, apiDot: true }
  }
  if (message.count === 0) {
    return { ...state, apiCount: null, apiDot: false }
  }
  return { ...state, apiCount: message.count, apiDot: false }
}

export function applyTitle(state: BadgeState, title: string, host: string): { state: BadgeState; effect: TitleEffect } {
  if (!state.titleSeen) {
    return { state: { ...state, titleSeen: true }, effect: 'none' }
  }
  const count = parseTitleCount(title, host)
  if (count !== null) {
    return { state: { ...state, titleCount: count }, effect: 'cancel-clear' }
  }
  if (state.titleCount !== null) {
    return { state, effect: 'schedule-clear' }
  }
  return { state, effect: 'none' }
}

export function expireTitleCount(state: BadgeState): BadgeState {
  if (state.titleCount === null) {
    return state
  }
  return { ...state, titleCount: null }
}

// Notifications with the same tag replace each other, so they count once.
export function addNotification(state: BadgeState, tag: string): BadgeState {
  if (tag) {
    if (state.notificationTags.includes(tag)) {
      return state
    }
    return { ...state, notifications: state.notifications + 1, notificationTags: [...state.notificationTags, tag] }
  }
  return { ...state, notifications: state.notifications + 1 }
}

export function clearNotifications(state: BadgeState): BadgeState {
  if (state.notifications === 0 && state.notificationTags.length === 0) {
    return state
  }
  return { ...state, notifications: 0, notificationTags: [] }
}

export function sameBadge(left: BadgeDisplay | null, right: BadgeDisplay | null): boolean {
  if (!left || !right) {
    return left === right
  }
  return left.count === right.count
}
