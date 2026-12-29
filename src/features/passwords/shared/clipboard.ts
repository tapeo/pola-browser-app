export function shouldClearClipboard(copied: string, current: string): boolean {
  if (!copied) {
    return false
  }
  return current === copied
}
