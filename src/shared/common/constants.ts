export const PROFILE_COLORS = ['blue', 'purple', 'pink', 'red', 'orange', 'yellow', 'green', 'teal']

export const PROFILE_EMOJIS = [
  { emoji: '🏠', name: 'Home' },
  { emoji: '💼', name: 'Work' },
  { emoji: '🎓', name: 'Study' },
  { emoji: '💻', name: 'Computer' },
  { emoji: '🎮', name: 'Games' },
  { emoji: '🛒', name: 'Shopping' },
  { emoji: '🎨', name: 'Art' },
  { emoji: '🎧', name: 'Music' },
  { emoji: '📚', name: 'Books' },
  { emoji: '🧪', name: 'Science' },
  { emoji: '🔒', name: 'Private' },
  { emoji: '🌱', name: 'Nature' },
  { emoji: '⚽', name: 'Sport' },
  { emoji: '🍿', name: 'Cinema' },
  { emoji: '🐱', name: 'Cat' },
  { emoji: '🙂', name: 'Smile' }
] as const

export const PROFILE_COLOR_HEX: Record<string, string> = {
  blue: '#0a84ff',
  purple: '#bf5af2',
  pink: '#ff375f',
  red: '#ff453a',
  orange: '#ff9f0a',
  yellow: '#ffd60a',
  green: '#32d74b',
  teal: '#64d2ff'
}

export const SIDEBAR_MIN_WIDTH = 200
export const SIDEBAR_MAX_WIDTH = 420
export const PANEL_MIN_WIDTH = 260
export const PANEL_MAX_WIDTH = 900
export const PANEL_HEADER_HEIGHT = 36
export const WINDOWS_TITLEBAR_HEIGHT = 32
export const PANEL_RESIZER_WIDTH = 6
export const SIDEBAR_PEEK_EDGE_WIDTH = 6
export const SIDEBAR_PEEK_DWELL_MS = 150
export const SIDEBAR_PEEK_CLOSE_DELAY_MS = 400
export const SIDEBAR_PEEK_TOLERANCE = 8
export const SIDEBAR_MOTION_OPEN_MS = 200
export const SIDEBAR_MOTION_CLOSE_MS = 160
export const SIDEBAR_MOTION_MIN_RETARGET_MS = 80
export const SIDEBAR_MOTION_FRAME_MS = 16
export const SIDEBAR_TRAFFIC_LIGHTS_MIN_WIDTH = 80
export const FIND_BAR_HEIGHT = 40
export const CONTENT_DIVIDER = 1
export const MAX_HISTORY_ENTRIES = 25
export const MAX_DOWNLOADS = 200
export const MAX_CLOSED_TABS = 20

export const NEW_TAB_PANEL_WIDTH = 560
export const NEW_TAB_PANEL_HEIGHT = 96
export const NEW_TAB_SHADOW_INSET = {
  top: 40,
  right: 48,
  bottom: 64,
  left: 48
} as const
export const MAX_NEW_TAB_PANEL_HEIGHT = 600
