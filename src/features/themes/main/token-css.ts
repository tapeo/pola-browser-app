import { tokenCssValue } from './token-format'
import { COLOR_TOKENS, FIXED_CSS_VARS, METRIC_TOKENS, tokenDefault } from './tokens'
import type { TokenDefinition } from './token-types'

const BLOCK_INDENT = '  '
const NESTED_INDENT = '    '

function colorDeclaration(token: TokenDefinition, dark: boolean): string {
  const value = tokenDefault(token, dark)
  return `${BLOCK_INDENT}--${token.name}: ${String(value)};`
}

function metricDeclaration(token: TokenDefinition): string {
  const value = tokenCssValue(token.kind, token.default)
  return `${BLOCK_INDENT}--${token.name}: ${value};`
}

function fixedDeclaration(name: string, value: string): string {
  return `${BLOCK_INDENT}--${name}: ${value};`
}

function lightBlock(): string[] {
  const lines: string[] = [':root {', `${BLOCK_INDENT}color-scheme: light;`]
  for (const token of COLOR_TOKENS) {
    lines.push(colorDeclaration(token, false))
  }
  for (const token of METRIC_TOKENS) {
    lines.push(metricDeclaration(token))
  }
  for (const [name, value] of Object.entries(FIXED_CSS_VARS)) {
    lines.push(fixedDeclaration(name, value))
  }
  lines.push('}')
  return lines
}

function darkColorDeclarations(): string[] {
  const lines: string[] = []
  for (const token of COLOR_TOKENS) {
    lines.push(colorDeclaration(token, true))
  }
  return lines
}

function mediaDarkBlock(): string[] {
  const lines: string[] = ['@media (prefers-color-scheme: dark) {', '  :root {', `${NESTED_INDENT}color-scheme: dark;`]
  for (const token of COLOR_TOKENS) {
    lines.push(`  ${colorDeclaration(token, true)}`)
  }
  lines.push('  }')
  lines.push('}')
  return lines
}

function dataThemeDarkBlock(): string[] {
  const lines: string[] = [":root[data-theme='dark'] {", `${BLOCK_INDENT}color-scheme: dark;`]
  for (const line of darkColorDeclarations()) {
    lines.push(line)
  }
  lines.push('}')
  return lines
}

function dataThemeLightBlock(): string[] {
  const lines: string[] = [":root[data-theme='light'] {", `${BLOCK_INDENT}color-scheme: light;`]
  for (const token of COLOR_TOKENS) {
    lines.push(colorDeclaration(token, false))
  }
  lines.push('}')
  return lines
}

export function generateTokensCss(): string {
  const lines: string[] = []
  const blocks = [lightBlock(), mediaDarkBlock(), dataThemeDarkBlock(), dataThemeLightBlock()]
  for (let index = 0; index < blocks.length; index += 1) {
    if (index > 0) {
      lines.push('')
    }
    for (const line of blocks[index]) {
      lines.push(line)
    }
  }
  return `${lines.join('\n')}\n`
}
