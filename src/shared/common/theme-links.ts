// Links that add a theme from the gallery at polabrowser.com: pola://themes/<id>.
// Only the id travels in the link. The app fetches the theme itself from THEME_GALLERY_ORIGIN.

export const THEME_GALLERY_ORIGIN = 'https://polabrowser.com'
export const THEME_LINK_PROTOCOL = 'pola:'

const THEME_LINK_ID = /^[a-z0-9][a-z0-9-]{0,47}$/

// Returns the theme id of a pola://themes/<id> link, or null for anything else:
// other hosts, other paths, a query, a hash, credentials or a port.
export function parseThemeLink(raw: string): string | null {
  let parsed: URL
  try {
    parsed = new URL(raw)
  } catch {
    return null
  }
  if (parsed.protocol !== THEME_LINK_PROTOCOL) {
    return null
  }
  if (parsed.host !== 'themes' || parsed.search !== '' || parsed.hash !== '' || parsed.username !== '' || parsed.password !== '') {
    return null
  }
  const match = /^\/([^/]+)\/?$/.exec(parsed.pathname)
  if (!match || !THEME_LINK_ID.test(match[1])) {
    return null
  }
  return match[1]
}

export function themeLinkFor(id: string): string {
  return `pola://themes/${id}`
}

export function themeInstallUrl(id: string, origin: string = THEME_GALLERY_ORIGIN): string {
  return `${origin}/themes/${encodeURIComponent(id)}/install.json`
}

// True for pages of the gallery site. A pola:// link clicked inside Pola is honored only from there.
export function isThemeGalleryUrl(raw: string, origin: string = THEME_GALLERY_ORIGIN): boolean {
  try {
    return new URL(raw).origin === origin
  } catch {
    return false
  }
}
