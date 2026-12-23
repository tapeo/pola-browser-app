import template from './guide-template.md?raw'
import {
  generateBuiltinThemesTable,
  generateCompactTable,
  generateTerminalPaperExample,
  generateGuideColorTokensTable,
  generateGuideIconKeysTable,
  generateGuideLimits,
  generateGuideMetricTokensTable,
  generateGuidePartStateKeys,
  generateGuidePartStyleTable,
  generateGuidePartTable,
  generateGuideStateTable,
  generateIconChoicesList,
  generateInlineList,
  generateStarterExample
} from './token-docs'
import { DENSITIES, HIDEABLE_PART_NAMES, REGION_NAMES, RESERVED_IDS, SIDEBAR_BLOCK_NAMES, SIDEBAR_POSITIONS, WINDOW_MATERIALS, WINDOW_NAMES } from './tokens'

export interface CssRecipe {
  title: string
  css: string
}

export function extractCssRecipes(markdown: string): CssRecipe[] {
  const headingMatch = /^### Recipes\s*$/m.exec(markdown)
  if (!headingMatch) {
    return []
  }
  const afterHeading = markdown.slice(headingMatch.index + headingMatch[0].length)
  const nextHeading = /^#{2,3} /m.exec(afterHeading)
  let section = afterHeading
  if (nextHeading) {
    section = afterHeading.slice(0, nextHeading.index)
  }
  const headers: { index: number; title: string }[] = []
  const headerPattern = /^\d+\.\s+(.+):\s*$/gm
  let headerMatch: RegExpExecArray | null = null
  while ((headerMatch = headerPattern.exec(section)) !== null) {
    headers.push({ index: headerMatch.index, title: headerMatch[1].trim() })
  }
  const recipes: CssRecipe[] = []
  for (let index = 0; index < headers.length; index += 1) {
    let end = section.length
    if (index + 1 < headers.length) {
      end = headers[index + 1].index
    }
    const chunk = section.slice(headers[index].index, end)
    const block = /```css\n([\s\S]*?)```/.exec(chunk)
    if (!block) {
      throw new Error(`CSS recipe "${headers[index].title}" has no css block`)
    }
    recipes.push({ title: headers[index].title, css: block[1].replace(/\n$/, '') })
  }
  return recipes
}

const PLACEHOLDERS: Record<string, () => string> = {
  'color-tokens': generateGuideColorTokensTable,
  'metric-tokens': generateGuideMetricTokensTable,
  'compact-table': generateCompactTable,
  'regions': () => generateInlineList(REGION_NAMES),
  'windows': () => generateInlineList(WINDOW_NAMES),
  'parts': generateGuidePartTable,
  'states': generateGuideStateTable,
  'part-style-props': generateGuidePartStyleTable,
  'part-state-keys': generateGuidePartStateKeys,
  'sidebar-blocks': () => generateInlineList(SIDEBAR_BLOCK_NAMES),
  'hideable-parts': () => generateInlineList(HIDEABLE_PART_NAMES),
  'materials': () => generateInlineList(WINDOW_MATERIALS),
  'sidebar-positions': () => generateInlineList(SIDEBAR_POSITIONS),
  'densities': () => generateInlineList(DENSITIES),
  'reserved-ids': () => generateInlineList(RESERVED_IDS),
  'limits': generateGuideLimits,
  'icon-keys': generateGuideIconKeysTable,
  'icon-ids': generateIconChoicesList,
  'builtin-themes': generateBuiltinThemesTable,
  'example-starter': generateStarterExample,
  'example-terminal-paper': generateTerminalPaperExample
}

const PLACEHOLDER_PATTERN = /<!-- pola:([a-z0-9-]+) -->/g

let cached: string | null = null

export function buildThemeGuide(): string {
  if (cached !== null) {
    return cached
  }
  const normalized = template.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  const replaced = normalized.replace(PLACEHOLDER_PATTERN, (_match, name: string) => {
    const generator = PLACEHOLDERS[name]
    if (!generator) {
      throw new Error(`Unknown theme guide placeholder: ${name}`)
    }
    return generator()
  })
  const body = replaced.replace(/\n+$/, '')
  cached = `${body}\n`
  return cached
}
