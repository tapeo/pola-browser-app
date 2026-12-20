import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'
import { DEFAULT_ICONS, ICON_CHOICES, ICON_KEYS } from '@/shared/common/icons'

import { sanitizeThemeCss } from './css'
import { buildThemeGuide, extractCssRecipes } from './guide'
import { parseThemeObject } from './parse'
import type { ParsedTheme } from './parse'
import { buildThemeJsonSchema } from './schema'
import {
  COMPACT_METRICS,
  DENSITIES,
  HIDEABLE_PART_NAMES,
  PART_NAMES,
  PART_STYLE_PROPERTIES,
  SIDEBAR_BLOCK_NAMES,
  PART_STATES,
  REGION_NAMES,
  RESERVED_IDS,
  SIDEBAR_POSITIONS,
  TOKEN_DEFINITIONS,
  WINDOW_MATERIALS,
  WINDOW_NAMES
} from './tokens'

interface SchemaNode {
  properties?: Record<string, SchemaNode>
  enum?: string[]
}

function schemaProperties(): Record<string, SchemaNode> {
  const schema = buildThemeJsonSchema() as SchemaNode
  return schema.properties ?? {}
}

function guideJsonBlocks(guide: string): string[] {
  const blocks: string[] = []
  const pattern = /```json\n([\s\S]*?)```/g
  let match = pattern.exec(guide)
  while (match) {
    blocks.push(match[1])
    match = pattern.exec(guide)
  }
  return blocks
}

function expectBackticked(guide: string, values: Iterable<string>): void {
  for (const value of values) {
    expect(guide, `missing backticked value: ${value}`).toContain(`\`${value}\``)
  }
}

describe('buildThemeGuide', () => {
  it('is deterministic and normalized', () => {
    const first = buildThemeGuide()
    const second = buildThemeGuide()
    expect(first).toBe(second)
    expect(first).not.toContain('\r')
    expect(first.endsWith('\n')).toBe(true)
    expect(first.endsWith('\n\n')).toBe(false)
    expect(first).not.toContain('<!-- pola:')
    expect(first).not.toContain('src/')
    expect(first).not.toContain('/Users/')
    expect(first.startsWith('# Pola theme guide')).toBe(true)
  })

  it('covers schema keys, tokens, enums, icons and built-in ids', () => {
    const guide = buildThemeGuide()
    const properties = schemaProperties()
    expectBackticked(guide, Object.keys(properties))
    expectBackticked(guide, Object.keys(properties.layout?.properties ?? {}))
    expectBackticked(guide, TOKEN_DEFINITIONS.map((token) => token.name))
    expectBackticked(guide, REGION_NAMES)
    expectBackticked(guide, WINDOW_NAMES)
    expectBackticked(guide, PART_NAMES)
    expectBackticked(guide, PART_STATES.map((state) => state.name))
    expectBackticked(guide, SIDEBAR_BLOCK_NAMES)
    expectBackticked(guide, HIDEABLE_PART_NAMES)
    expectBackticked(guide, PART_STYLE_PROPERTIES.map((property) => property.name))
    expectBackticked(guide, WINDOW_MATERIALS)
    expectBackticked(guide, DENSITIES)
    expectBackticked(guide, SIDEBAR_POSITIONS)
    expectBackticked(guide, ICON_KEYS)
    expectBackticked(guide, ICON_CHOICES)
    expectBackticked(guide, Object.keys(COMPACT_METRICS))
    expectBackticked(guide, RESERVED_IDS)
    for (const key of ICON_KEYS) {
      expect(guide).toContain(`| \`${key}\` | \`${DEFAULT_ICONS[key]}\` |`)
    }
    for (const value of [...REGION_NAMES, ...WINDOW_MATERIALS, ...DENSITIES, ...SIDEBAR_POSITIONS]) {
      expect(guide).toContain(`\`${value}\``)
    }
  })

  it('contains only valid theme JSON examples', () => {
    const guide = buildThemeGuide()
    const blocks = guideJsonBlocks(guide)
    expect(blocks.length).toBeGreaterThan(0)
    const expectedParsed: ParsedTheme[] = []
    for (let index = 0; index < blocks.length; index += 1) {
      const parsed = JSON.parse(blocks[index]) as unknown
      const theme = parseThemeObject(`example-${index + 1}`, parsed, 'user')
      expect(theme.status, `example-${index + 1} issues: ${theme.issues.join('; ')}`).toBe('ok')
      expect(theme.issues).toEqual([])
      expectedParsed.push(theme)
    }
    expect(expectedParsed.length).toBe(blocks.length)
  })

  it('extracts the css recipes in order and matches the css fences', () => {
    const guide = buildThemeGuide()
    const recipes = extractCssRecipes(guide)
    const titles = recipes.map((recipe) => recipe.title)
    expect(titles).toEqual([
      'Sidebar gradient with a different stop per mode',
      'Grain on the sidebar from an inline SVG',
      'Grid paper on the content area',
      'Accent bar on the active tab',
      'Glow on the active tab',
      'Muted unloaded tabs',
      'Animated border on the address row',
      'Essentials as cards with clipped corners',
      'Pill for the active Settings item',
      'Alternating download rows',
      'Light sweep on hover over sidebar rows'
    ])
    for (const recipe of recipes) {
      expect(sanitizeThemeCss(recipe.css).issue).toBeNull()
    }
    const heading = guide.indexOf('### Recipes')
    const after = guide.slice(heading)
    const next = after.slice('### Recipes'.length).search(/^#{2,3} /m)
    const section = next >= 0 ? after.slice(0, '### Recipes'.length + next) : after
    const fences = section.match(/```css\n/g) ?? []
    expect(fences.length).toBe(recipes.length)
  })

  it('keeps every css recipe inside the sanitizer rules', () => {
    const guide = buildThemeGuide()
    const blocks: string[] = []
    const pattern = /```css\n([\s\S]*?)```/g
    let match = pattern.exec(guide)
    while (match) {
      blocks.push(match[1])
      match = pattern.exec(guide)
    }
    expect(blocks.length).toBeGreaterThan(0)
    for (const block of blocks) {
      const result = sanitizeThemeCss(block)
      expect(result.issue).toBeNull()
      expect(result.css).not.toBe('')
    }
  })

  it('keeps docs/design.md in sync', () => {
    const guide = buildThemeGuide()
    const target = path.resolve(process.cwd(), 'docs/design.md')
    if (process.env.POLA_WRITE_THEME_GUIDE === '1') {
      fs.writeFileSync(target, guide, 'utf8')
    }
    expect(fs.readFileSync(target, 'utf8')).toBe(guide)
  })
})
