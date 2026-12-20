export function pastedThemeHasCss(text: string): boolean {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return false
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return false
  }
  const css = (raw as { css?: unknown }).css
  if (typeof css === 'string') {
    return css.trim() !== ''
  }
  if (Array.isArray(css)) {
    for (const item of css) {
      if (typeof item === 'string' && item.trim() !== '') {
        return true
      }
    }
  }
  return false
}
