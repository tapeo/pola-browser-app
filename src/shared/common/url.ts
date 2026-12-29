export const SEARCH_ENGINES: Record<string, { name: string; template: string }> = {
  google: { name: 'Google', template: 'https://www.google.com/search?q=%s' },
  duckduckgo: { name: 'DuckDuckGo', template: 'https://duckduckgo.com/?q=%s' },
  bing: { name: 'Bing', template: 'https://www.bing.com/search?q=%s' },
  custom: { name: 'Custom', template: '' }
}

const ALLOWED_SCHEMES = ['http:', 'https:', 'file:', 'about:', 'chrome-extension:', 'chrome:', 'view-source:', 'data:']

export function searchTemplateFor(engine: string, custom: string): string {
  if (engine === 'custom') {
    if (custom.includes('%s')) {
      return custom
    }
    return SEARCH_ENGINES.google.template
  }
  const preset = SEARCH_ENGINES[engine]
  if (preset) {
    return preset.template
  }
  return SEARCH_ENGINES.google.template
}

export function toSearchUrl(text: string, engine: string, custom: string): string {
  const template = searchTemplateFor(engine, custom)
  return template.replace('%s', encodeURIComponent(text))
}

export function searchHomeUrl(engine: string, custom: string): string {
  const template = searchTemplateFor(engine, custom)
  const base = template.split('%s')[0]
  try {
    return `${new URL(base).origin}/`
  } catch {
    return `${new URL(SEARCH_ENGINES.google.template).origin}/`
  }
}

export function hasAllowedScheme(text: string): boolean {
  const match = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(text)
  if (!match) {
    return false
  }
  return ALLOWED_SCHEMES.includes(`${match[1].toLowerCase()}:`)
}

export function looksLikeLocalhost(text: string): boolean {
  return /^localhost(:\d+)?(\/.*)?$/i.test(text)
}

export function looksLikeHost(text: string): boolean {
  if (/\s/.test(text)) {
    return false
  }
  if (text.startsWith('[')) {
    return true
  }
  const hostPart = text.split('/')[0].split(':')[0]
  return hostPart.includes('.') && !hostPart.startsWith('.') && !hostPart.endsWith('.')
}

function addressForInput(text: string): string | null {
  if (hasAllowedScheme(text)) {
    return text
  }
  if (looksLikeLocalhost(text)) {
    return `http://${text}`
  }
  if (looksLikeHost(text)) {
    return `https://${text}`
  }
  return null
}

export function resolveAddress(rawText: string): string | null {
  const text = rawText.trim()
  if (!text) {
    return null
  }
  const candidate = addressForInput(text)
  if (!candidate) {
    return null
  }
  try {
    return new URL(candidate).toString()
  } catch {
    return null
  }
}

export function resolveInput(rawText: string, engine: string, custom: string): string | null {
  const text = rawText.trim()
  if (!text) {
    return null
  }
  const address = addressForInput(text)
  if (address) {
    return address
  }
  return toSearchUrl(text, engine, custom)
}

export function displayUrl(url: string): string {
  if (!url) {
    return ''
  }
  try {
    const parsed = new URL(url)
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      const path = parsed.pathname === '/' ? '' : parsed.pathname
      return `${parsed.host}${path}${parsed.search}${parsed.hash}`
    }
    return url
  } catch {
    return url
  }
}

export function siteLabel(url: string): string {
  if (!url) {
    return ''
  }
  try {
    const parsed = new URL(url)
    if (!parsed.hostname) {
      return ''
    }
    return parsed.host.replace(/^www\./i, '')
  } catch {
    return ''
  }
}

export function urlOrigin(raw: string): string {
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    return ''
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return ''
  }
  if (!parsed.hostname) {
    return ''
  }
  return parsed.origin
}

export function urlHost(raw: string): string {
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    return ''
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return ''
  }
  if (!parsed.hostname) {
    return ''
  }
  return parsed.host
}

export function siteKey(url: string): string {
  return urlHost(url).replace(/^www\./i, '')
}

export function isWebUrl(raw: string): boolean {
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    return false
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false
  }
  return parsed.hostname.length > 0
}

export function sameOrigin(a: string, b: string): boolean {
  try {
    return new URL(a).origin === new URL(b).origin
  } catch {
    return false
  }
}
