import { toSingleEmoji } from '@/shared/common/emoji'

const ICON_EMOJIS: Record<string, string> = {
  flame: '🔥',
  'grid-2x2': '🔲',
  code: '💻',
  flask: '🧪',
  terminal: '⌨️',
  book: '📚',
  bookmark: '🔖',
  briefcase: '💼',
  star: '⭐',
  heart: '❤️',
  home: '🏠',
  globe: '🌐',
  music: '🎵',
  video: '🎬',
  image: '🖼️',
  palette: '🎨',
  brush: '🖌️',
  gamepad: '🎮',
  trophy: '🏆',
  school: '🎓',
  chat: '💬',
  mail: '✉️',
  calendar: '📅',
  cloud: '☁️',
  sun: '☀️',
  moon: '🌙',
  leaf: '🍃',
  tree: '🌳',
  plant: '🌱',
  paw: '🐾',
  planet: '🪐',
  airplane: '✈️',
  shopping: '🛒',
  coins: '🪙',
  gift: '🎁',
  lock: '🔒',
  shield: '🛡️',
  key: '🔑',
  bug: '🐛',
  wrench: '🔧',
  settings: '⚙️',
  lightning: '⚡',
  flag: '🚩',
  location: '📍',
  map: '🗺️',
  people: '👥',
  pizza: '🍕',
  cutlery: '🍴',
  cookie: '🍪',
  egg: '🥚',
  bed: '🛏️',
  bell: '🔔',
  folder: '📁',
  page: '📄',
  inbox: '📥',
  layers: '🗂️',
  search: '🔍',
  umbrella: '☂️',
  weight: '🏋️',
  basket: '🧺',
  build: '🏗️',
  history: '🕘',
  'american-football': '🏈',
  baseball: '⚾',
  circle: '⚪',
  square: '⬛',
  shapes: '🔷',
  checkbox: '☑️'
}

export function zenIconEmoji(icon?: string | null): string {
  if (!icon) {
    return '🌐'
  }
  const emoji = toSingleEmoji(icon)
  if (emoji) {
    return emoji
  }
  const clean = icon.split(/[?#]/)[0]
  const parts = clean.split('/')
  const file = parts[parts.length - 1]
  let name = file
  if (name.endsWith('.svg')) {
    name = name.slice(0, -4)
  }
  const mapped = ICON_EMOJIS[name.toLowerCase()]
  if (mapped) {
    return mapped
  }
  return '🌐'
}
