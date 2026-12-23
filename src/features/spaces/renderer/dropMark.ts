import type { CSSProperties } from 'react'
import type { DropMark } from '../shared/sidebarDrop'

export function dropMarkClass(mark: DropMark | null, lineId: string): string {
  if (!mark || mark.lineId !== lineId) {
    return ''
  }
  return ' drop-' + mark.edge
}

export function dropMarkStyle(mark: DropMark | null, lineId: string, lineDepth: number): CSSProperties | undefined {
  if (!mark || mark.lineId !== lineId) {
    return undefined
  }
  const style: Record<string, string> = { '--drop-depth': String(mark.depth - lineDepth) }
  return style as unknown as CSSProperties
}
