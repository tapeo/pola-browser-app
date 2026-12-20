import { MAX_CSS_CHARS } from './tokens'

export interface CssSanitizeResult {
  css: string
  issue: string | null
}

const BLOCKED_PATTERNS: { pattern: RegExp; label: string }[] = [
  { pattern: /@import\b/i, label: '@import' },
  { pattern: /@charset\b/i, label: '@charset' },
  { pattern: /@namespace\b/i, label: '@namespace' },
  { pattern: /image-set\(/i, label: 'image-set()' },
  { pattern: /image\(/i, label: 'image()' },
  { pattern: /\bsrc\(/i, label: 'src()' },
  { pattern: /expression\(/i, label: 'expression()' }
]

function lineAt(text: string, index: number): number {
  let line = 1
  for (let cursor = 0; cursor < index; cursor += 1) {
    if (text.charCodeAt(cursor) === 10) {
      line += 1
    }
  }
  return line
}

export function splitCssLines(css: string): string[] {
  const lines = css.split(/\r?\n/)
  if (lines.length > 0 && lines[lines.length - 1] === '') {
    lines.pop()
  }
  return lines
}

function safeUrlArgument(argument: string): boolean {
  const trimmed = argument.trim().toLowerCase()
  return trimmed.startsWith('data:image/')
}

export function sanitizeThemeCss(css: string): CssSanitizeResult {
  if (css.length > MAX_CSS_CHARS) {
    return { css: '', issue: `css is longer than ${MAX_CSS_CHARS} characters and was ignored` }
  }
  const trimmed = css.trim()
  if (!trimmed) {
    return { css: '', issue: null }
  }
  const backslash = trimmed.indexOf('\\')
  if (backslash >= 0) {
    const line = lineAt(trimmed, backslash)
    return {
      css: '',
      issue: `css was ignored: line ${line} contains a backslash; type the character itself instead of a CSS escape`
    }
  }
  for (const blocked of BLOCKED_PATTERNS) {
    const match = blocked.pattern.exec(trimmed)
    if (match) {
      const line = lineAt(trimmed, match.index)
      return { css: '', issue: `css was ignored: line ${line} uses ${blocked.label}, which is not allowed` }
    }
  }
  const urlPattern = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)]*?))\s*\)/gi
  let match: RegExpExecArray | null = null
  let scanned = 0
  while ((match = urlPattern.exec(trimmed)) !== null) {
    const between = trimmed.slice(scanned, match.index)
    const strayOffset = between.search(/url\(/i)
    if (strayOffset >= 0) {
      const line = lineAt(trimmed, scanned + strayOffset)
      return { css: '', issue: `css was ignored: line ${line} has a url() that could not be read` }
    }
    scanned = urlPattern.lastIndex
    let argument = ''
    if (match[1] !== undefined) {
      argument = match[1]
    } else if (match[2] !== undefined) {
      argument = match[2]
    } else if (match[3] !== undefined) {
      argument = match[3]
    }
    if (!safeUrlArgument(argument)) {
      const line = lineAt(trimmed, match.index)
      return { css: '', issue: `css was ignored: line ${line} has a url() that does not start with data:image/` }
    }
  }
  const tail = trimmed.slice(scanned)
  const tailOffset = tail.search(/url\(/i)
  if (tailOffset >= 0) {
    const line = lineAt(trimmed, scanned + tailOffset)
    return { css: '', issue: `css was ignored: line ${line} has a url() that could not be read` }
  }
  return { css: `${trimmed}\n`, issue: null }
}
