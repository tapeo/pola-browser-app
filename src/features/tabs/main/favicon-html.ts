import { isSvgFaviconUrl } from './favicon-candidates'

const ICON_RELS = new Set(['icon', 'apple-touch-icon', 'apple-touch-icon-precomposed'])
const LINK_TAG = /<link\b[^>]*>/gi
const ATTRIBUTE = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g

function attributesOf(tag: string): Map<string, string> {
  const attrs = new Map<string, string>()
  const body = tag.slice(5, tag.endsWith('/>') ? -2 : -1)
  for (const match of body.matchAll(ATTRIBUTE)) {
    const name = match[1].toLowerCase()
    if (attrs.has(name)) {
      continue
    }
    const value = match[2] ?? match[3] ?? match[4] ?? ''
    attrs.set(name, value)
  }
  return attrs
}

function resolveIconUrl(href: string, baseUrl: string, type: string): string | null {
  if (href.startsWith('data:')) {
    if (!href.startsWith('data:image/') || isSvgFaviconUrl(href) || type.includes('svg')) {
      return null
    }
    return href
  }
  let resolved: URL
  try {
    resolved = new URL(href, baseUrl)
  } catch {
    return null
  }
  if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
    return null
  }
  if (type.includes('svg') || isSvgFaviconUrl(resolved.toString())) {
    return null
  }
  return resolved.toString()
}

export function declaredIconsFromHtml(html: string, baseUrl: string): string[] {
  const icons: string[] = []
  const seen = new Set<string>()
  for (const match of html.matchAll(LINK_TAG)) {
    const attrs = attributesOf(match[0])
    const rel = (attrs.get('rel') ?? '').toLowerCase().split(/\s+/)
    if (!rel.some((token) => ICON_RELS.has(token))) {
      continue
    }
    const href = attrs.get('href') ?? ''
    if (!href) {
      continue
    }
    const icon = resolveIconUrl(href, baseUrl, (attrs.get('type') ?? '').toLowerCase())
    if (!icon || seen.has(icon)) {
      continue
    }
    seen.add(icon)
    icons.push(icon)
  }
  return icons
}
