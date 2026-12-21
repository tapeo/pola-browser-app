export const STREAMING_DOMAINS: readonly string[] = [
  'netflix.com',
  'primevideo.com',
  'disneyplus.com',
  'hulu.com',
  'max.com',
  'hbomax.com',
  'peacocktv.com',
  'paramountplus.com',
  'spotify.com',
  'deezer.com',
  'tidal.com',
  'crunchyroll.com',
  'dazn.com',
  'nowtv.com',
  'hotstar.com',
  'jiohotstar.com',
  'viu.com',
  'tv.apple.com',
  'music.apple.com'
]

export function isKnownStreamingDomain(rawUrl: string): boolean {
  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    return false
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false
  }
  const host = parsed.hostname.toLowerCase().replace(/\.$/, '')
  if (!host) {
    return false
  }
  for (const domain of STREAMING_DOMAINS) {
    if (host === domain || host.endsWith(`.${domain}`)) {
      return true
    }
  }
  return false
}
