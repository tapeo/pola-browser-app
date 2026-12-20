import { DEFAULT_ICONS, ICON_CHOICES, ICON_KEYS } from '@/shared/common/icons'

import { SYSTEM_THEME, buildTemplate, getBuiltinThemes, serializeTheme } from './builtins'
import type { ParsedTheme } from './parse'
import { supportsSlot } from './resolve'
import { COLOR_TOKENS, COMPACT_METRICS, MAX_CSS_CHARS, MAX_FILE_BYTES, MAX_THEME_FILES, METRIC_TOKENS, PART_DEFINITIONS, PART_STATE_ORDER, PART_STATES, PART_STYLE_PROPERTIES, THEME_ID_PATTERN } from './tokens'
import type { TokenDefinition } from './token-types'

const TYPE_LABELS: Record<string, string> = {
  length: 'px',
  duration: 'ms',
  number: 'number',
  radius: 'radius',
  'corner-shape': 'corner shape',
  keyword: 'keyword',
  font: 'font',
  'font-weight': 'font weight',
  easing: 'easing'
}

function cell(value: string): string {
  return value.replace(/\|/g, '\\|')
}

function rangeLabel(token: TokenDefinition): string {
  if (token.kind === 'radius') {
    return '0 to 999 px, 0 to 100 %, or capsule'
  }
  if (token.kind === 'corner-shape') {
    return 'round, squircle, bevel, notch, scoop, superellipse(k), k from -10 to 10'
  }
  if (token.kind === 'keyword') {
    if (token.options) {
      return token.options.join(', ')
    }
    return ''
  }
  if (token.kind === 'font') {
    return 'safe font family, up to 300 characters'
  }
  if (token.kind === 'easing') {
    return 'linear, ease, ease-in, ease-out, ease-in-out, cubic-bezier(a, b, c, d)'
  }
  if (token.min !== undefined && token.max !== undefined) {
    if (token.kind === 'duration') {
      return `${token.min} to ${token.max} ms`
    }
    return `${token.min} to ${token.max}`
  }
  return ''
}

export function generateColorTokensTable(): string {
  const lines: string[] = ['| Token | Meaning |', '| --- | --- |']
  for (const token of COLOR_TOKENS) {
    lines.push(`| \`${token.name}\` | ${cell(token.description)} |`)
  }
  return lines.join('\n')
}

export function generateMetricTokensTable(): string {
  const lines: string[] = ['| Token | Type | Default | Range | Meaning |', '| --- | --- | --- | --- | --- |']
  for (const token of METRIC_TOKENS) {
    const type = TYPE_LABELS[token.kind]
    const defaultValue = String(token.default)
    const format = `\`${cell(defaultValue)}\``
    lines.push(`| \`${token.name}\` | ${type} | ${format} | ${cell(rangeLabel(token))} | ${cell(token.description)} |`)
  }
  return lines.join('\n')
}

export interface GuideBuiltinRow {
  id: string
  name: string
  appearance: string
  supportsLight: boolean
  supportsDark: boolean
  vibrancy: boolean
}

function markdownCell(value: string): string {
  return `\`${cell(value)}\``
}

function slotMark(yes: boolean): string {
  if (yes) {
    return 'yes'
  }
  return 'no'
}

export function generateGuideColorTokensTable(): string {
  const lines: string[] = ['| Token | Group | Accepts | Light default | Dark default | Meaning |', '| --- | --- | --- | --- | --- | --- |']
  for (const token of COLOR_TOKENS) {
    let accepts = 'color'
    if (token.kind === 'shadow') {
      accepts = 'box-shadow'
    } else if (token.image) {
      accepts = 'color, gradient or data:image'
    }
    let darkDefault: string | number = token.default
    if (token.darkDefault !== undefined) {
      darkDefault = token.darkDefault
    }
    lines.push(
      `| \`${token.name}\` | ${cell(token.group)} | ${accepts} | ${markdownCell(String(token.default))} | ${markdownCell(String(darkDefault))} | ${cell(token.description)} |`
    )
  }
  return lines.join('\n')
}

export function generateGuideMetricTokensTable(): string {
  const lines: string[] = ['| Token | Group | Type | Default | Compact | Range | Meaning |', '| --- | --- | --- | --- | --- | --- | --- |']
  for (const token of METRIC_TOKENS) {
    const type = TYPE_LABELS[token.kind] ?? token.kind
    const compact = COMPACT_METRICS[token.name]
    let compactCell = ''
    if (compact !== undefined) {
      compactCell = markdownCell(String(compact))
    }
    lines.push(
      `| \`${token.name}\` | ${cell(token.group)} | ${type} | ${markdownCell(String(token.default))} | ${compactCell} | ${cell(rangeLabel(token))} | ${cell(token.description)} |`
    )
  }
  return lines.join('\n')
}

export function generateCompactTable(): string {
  const lines: string[] = ['| Token | Comfortable | Compact |', '| --- | --- | --- |']
  for (const token of METRIC_TOKENS) {
    const compact = COMPACT_METRICS[token.name]
    if (compact === undefined) {
      continue
    }
    lines.push(`| \`${token.name}\` | ${markdownCell(String(token.default))} | ${markdownCell(String(compact))} |`)
  }
  return lines.join('\n')
}

export function generateGuideIconKeysTable(): string {
  const lines: string[] = []
  for (const key of ICON_KEYS) {
    lines.push(`| \`${key}\` | \`${DEFAULT_ICONS[key]}\` |`)
  }
  return lines.join('\n')
}

export function generateIconChoicesList(): string {
  return [...ICON_CHOICES]
    .sort()
    .map((id) => `\`${id}\``)
    .join(', ')
}

export function generateInlineList(items: readonly string[]): string {
  return items.map((item) => `\`${item}\``).join(', ')
}

export function generateGuideLimits(): string {
  const fileKib = MAX_FILE_BYTES / 1024
  const cssKib = MAX_CSS_CHARS / 1024
  return `At most ${MAX_THEME_FILES} theme files are read, each at most ${fileKib} KiB. The CSS string is limited to ${cssKib} KiB. Theme ids match \`${THEME_ID_PATTERN.source}\`.`
}

export function generateBuiltinThemesTable(): string {
  const rows: string[] = []
  const themes = [SYSTEM_THEME, ...getBuiltinThemes()]
  for (const theme of themes) {
    const supportsLight = supportsSlot(theme, 'light')
    const supportsDark = supportsSlot(theme, 'dark')
    rows.push(
      `| \`${theme.id}\` | ${cell(theme.name)} | \`${theme.appearance}\` | ${slotMark(supportsLight)} | ${slotMark(supportsDark)} | ${slotMark(theme.vibrancy)} |`
    )
  }
  return rows.join('\n')
}

export function generateStarterExample(): string {
  return fencedJson(serializeTheme(buildTemplate('My theme')))
}

export function generateGraphiteExample(): string {
  let graphite: ParsedTheme | null = null
  for (const theme of getBuiltinThemes()) {
    if (theme.id === 'graphite') {
      graphite = theme
    }
  }
  if (!graphite) {
    throw new Error('graphite built-in theme is missing')
  }
  return fencedJson(serializeTheme(graphite))
}

function fencedJson(text: string): string {
  let body = text
  if (body.endsWith('\n')) {
    body = body.slice(0, -1)
  }
  return ['```json', body, '```'].join('\n')
}

export function generateGuidePartTable(): string {
  const lines: string[] = ['| Part | Window | Description |', '| --- | --- | --- |']
  for (const part of PART_DEFINITIONS) {
    lines.push(`| \`${part.name}\` | \`${part.window}\` | ${cell(part.description)} |`)
  }
  return lines.join('\n')
}

export function generateGuideStateTable(): string {
  const lines: string[] = ['| State | Attribute | Parts | Values | Meaning |', '| --- | --- | --- | --- | --- |']
  for (const state of PART_STATES) {
    const parts = state.parts.map((part) => `\`${part}\``).join(', ')
    const values = (state.values ?? ['true', 'false']).map((value) => `\`${value}\``).join(', ')
    lines.push(
      `| \`${state.name}\` | \`data-${state.name}\` | ${parts} | ${values} | ${cell(state.description)} |`
    )
  }
  return lines.join('\n')
}

function partStyleTypeLabel(kind: string): string {
  if (kind === 'background') {
    return 'color, gradient or data:image'
  }
  if (kind === 'color') {
    return 'color'
  }
  if (kind === 'shadow') {
    return 'box-shadow'
  }
  if (kind === 'length') {
    return 'px'
  }
  if (kind === 'number') {
    return 'number'
  }
  if (kind === 'padding') {
    return 'px or padding'
  }
  if (kind === 'radius') {
    return 'radius'
  }
  if (kind === 'corner-shape') {
    return 'corner shape'
  }
  if (kind === 'font') {
    return 'font'
  }
  if (kind === 'font-weight') {
    return 'font weight'
  }
  return 'keyword'
}

function partStyleRange(property: (typeof PART_STYLE_PROPERTIES)[number]): string {
  if (property.kind === 'keyword') {
    return (property.options ?? []).join(', ')
  }
  if (property.kind === 'padding') {
    return '0 to 48 px, or one to four values in px or 0'
  }
  if (property.kind === 'radius') {
    return '0 to 999 px, 0 to 100 %, or capsule'
  }
  if (property.kind === 'corner-shape') {
    return 'round, squircle, bevel, notch, scoop or superellipse(k)'
  }
  if (property.kind === 'font-weight') {
    return '100 to 900'
  }
  if (property.min !== undefined && property.max !== undefined) {
    return `${property.min} to ${property.max}`
  }
  return ''
}

export function generateGuidePartStyleTable(): string {
  const lines: string[] = ['| Property | Style | Range | Meaning |', '| --- | --- | --- | --- |']
  for (const property of PART_STYLE_PROPERTIES) {
    lines.push(
      `| \`${property.name}\` | ${partStyleTypeLabel(property.kind)} | ${cell(partStyleRange(property))} | ${cell(property.description)} |`
    )
  }
  return lines.join('\n')
}

export function generateGuidePartStateKeys(): string {
  return PART_STATE_ORDER.map((state) => `\`${state}\``).join(', ')
}
