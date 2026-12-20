import { CONTENT_DIVIDER } from './constants'

export function sidebarInset(width: number, shown: boolean): number {
  if (!shown) {
    return 0
  }
  return width + CONTENT_DIVIDER
}
