import type { CSSProperties } from 'react'
import type { DropMark } from '../shared/sidebarDrop'

const INDENT_PER_DEPTH = 12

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
  const offset = (mark.depth - lineDepth) * INDENT_PER_DEPTH
  const style: Record<string, string> = { '--drop-indent': offset + 'px' }
  return style as unknown as CSSProperties
}
