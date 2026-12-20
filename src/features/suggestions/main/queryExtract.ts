import { normalizeQuery } from './normalize'

const DDG_HOSTS = new Set(['duckduckgo.com', 'www.duckduckgo.com', 'html.duckduckgo.com', 'lite.duckduckgo.com'])

function clean(raw: string | null): string | null {
  if (raw === null) {
    return null
  }
  const query = normalizeQuery(raw)
  return query || null
}

function extractFromTemplate(input: URL, template: string): string | null {
  const sentinel = '__POLA_Q__'
  let parsed: URL
  try {
    parsed = new URL(template.replace('%s', sentinel))
  } catch {
    return null
  }
  if (input.origin !== parsed.origin) {
    return null
  }
  if (parsed.search.includes(sentinel)) {
    for (const [key, value] of parsed.searchParams.entries()) {
      if (!value.includes(sentinel)) {
        continue
      }
      const found = input.searchParams.get(key)
      if (found !== null) {
        return clean(found)
      }
    }
    return null
  }
  if (parsed.pathname.includes(sentinel)) {
    const [before, after] = parsed.pathname.split(sentinel)
    if (
      input.pathname.length < before.length + after.length ||
      !input.pathname.startsWith(before) ||
      !input.pathname.endsWith(after)
    ) {
      return null
    }
    const middle = input.pathname.slice(before.length, input.pathname.length - after.length)
    try {
      return clean(decodeURIComponent(middle))
    } catch {
      return null
    }
  }
  return null
}

export function extractSearchQuery(rawUrl: string, _engine: string, customSearchUrl: string): string | null {
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    return null
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return null
  }
  const host = url.hostname.toLowerCase()
  const path = url.pathname

  if (/^(www\.)?google\.[a-z.]+$/i.test(host) && path === '/search') {
    const start = url.searchParams.get('start')
    if (start && Number(start) > 0) {
      return null
    }
    if (url.searchParams.get('tbm')) {
      return null
    }
    return clean(url.searchParams.get('q'))
  }

  if (DDG_HOSTS.has(host) && (path === '/' || path === '/html/' || path === '/lite/')) {
    return clean(url.searchParams.get('q'))
  }

  if (/^(www\.)?bing\.[a-z.]+$/i.test(host) && path === '/search') {
    const first = url.searchParams.get('first')
    if (first && Number(first) > 1) {
      return null
    }
    return clean(url.searchParams.get('q'))
  }

  if (customSearchUrl && customSearchUrl.includes('%s')) {
    return extractFromTemplate(url, customSearchUrl)
  }
  return null
}
