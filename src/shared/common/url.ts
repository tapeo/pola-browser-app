import { getDomain } from 'tldts'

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

export interface AddressDisplay {
  full: string
  subdomain: string
  domain: string
  insecure: boolean
}

function isLocalIpv4(host: string): boolean {
  const parts = host.split('.')
  if (parts.length !== 4) {
    return false
  }
  const numbers: number[] = []
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) {
      return false
    }
    const value = Number(part)
    if (value > 255) {
      return false
    }
    numbers.push(value)
  }
  const first = numbers[0]
  const second = numbers[1]
  if (first === 127 || first === 10 || first === 0) {
    return true
  }
  if (first === 169 && second === 254) {
    return true
  }
  if (first === 172 && second >= 16 && second <= 31) {
    return true
  }
  if (first === 192 && second === 168) {
    return true
  }
  return false
}

function isLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (host === 'localhost' || host.endsWith('.localhost')) {
    return true
  }
  if (host === '::1' || host === '0:0:0:0:0:0:0:1') {
    return true
  }
  if (host.includes(':')) {
    if (host.startsWith('fe80:') || host.startsWith('fc') || host.startsWith('fd')) {
      return true
    }
  }
  return isLocalIpv4(host)
}

export function addressDisplay(url: string): AddressDisplay {
  if (!url) {
    return { full: '', subdomain: '', domain: '', insecure: false }
  }
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return { full: url, subdomain: '', domain: url, insecure: false }
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { full: url, subdomain: '', domain: url, insecure: false }
  }
  const hostname = parsed.hostname.replace(/\.$/, '')
  let registrable = getDomain(hostname, { allowPrivateDomains: true })
  if (!registrable) {
    registrable = hostname
  }
  let subdomain = ''
  if (registrable.length < hostname.length) {
    subdomain = hostname.slice(0, hostname.length - registrable.length).replace(/\.$/, '')
  }
  let domain = registrable
  if (parsed.port) {
    domain = `${registrable}:${parsed.port}`
  }
  let insecure = false
  if (parsed.protocol === 'http:' && !isLocalHostname(hostname)) {
    insecure = true
  }
  return { full: url, subdomain, domain, insecure }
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
