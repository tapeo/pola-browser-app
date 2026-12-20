export type TokenKind =
  | 'color'
  | 'shadow'
  | 'length'
  | 'number'
  | 'duration'
  | 'radius'
  | 'corner-shape'
  | 'keyword'
  | 'font'
  | 'font-weight'
  | 'easing'

export interface TokenDefinition {
  name: string
  kind: TokenKind
  group: string
  description: string
  default: string | number
  darkDefault?: string | number
  min?: number
  max?: number
  step?: number
  options?: string[]
  /** Accepts CSS gradients and data:image URLs besides colors (background tokens). */
  image?: boolean
}

export function isColorKind(kind: TokenKind): boolean {
  return kind === 'color' || kind === 'shadow'
}
