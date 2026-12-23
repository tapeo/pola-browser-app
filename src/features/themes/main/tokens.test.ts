import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { generateTokensCss } from './token-css'
import { generateColorTokensTable, generateMetricTokensTable } from './token-docs'
import { BUILTIN_THEME_IDS, FIXED_CSS_VARS, REMOVED_BUILTIN_THEME_IDS, RESERVED_IDS, RETIRED_THEME_IDS, SYSTEM_THEME_ID, TOKEN_DEFINITIONS } from './tokens'

const UI_DIR = path.resolve(process.cwd(), 'src/shared/renderer/ui')

function readFile(filePath: string): string {
  return fs.readFileSync(filePath, 'utf8')
}

function sectionBetween(text: string, startMarker: string, endMarker: string): string {
  const start = text.indexOf(startMarker)
  const end = text.indexOf(endMarker)
  expect(start).toBeGreaterThanOrEqual(0)
  expect(end).toBeGreaterThan(start)
  return text.slice(start + startMarker.length, end).trim()
}

describe('theme tokens', () => {
  it('keeps tokens.generated.css in sync with the token registry', () => {
    const generated = generateTokensCss()
    expect(readFile(path.join(UI_DIR, 'tokens.generated.css'))).toBe(generated)
    for (const token of TOKEN_DEFINITIONS) {
      expect(generated).toContain(`--${token.name}:`)
    }
    for (const name of Object.keys(FIXED_CSS_VARS)) {
      expect(generated).toContain(`--${name}:`)
    }
  })

  it('loads the generated defaults from tokens.css', () => {
    const css = readFile(path.join(UI_DIR, 'tokens.css'))
    expect(css.trimStart().startsWith("@import './tokens.generated.css';")).toBe(true)
    expect(css).not.toContain('--label:')
  })

  it('keeps reference defaults unsuffixed', () => {
    const generated = generateTokensCss()
    expect(generated).toContain('--essential-gap: var(--space-4);')
    expect(generated).toContain('--essential-press-scale: var(--press-scale);')
    expect(generated).not.toContain('var(--space-4)px')
  })

  it('keeps retired theme ids reserved and pointing at built-ins or System', () => {
    const targets = [SYSTEM_THEME_ID, ...BUILTIN_THEME_IDS]
    for (const [oldId, newId] of Object.entries(RETIRED_THEME_IDS)) {
      expect(BUILTIN_THEME_IDS).not.toContain(oldId)
      expect(targets).toContain(newId)
      expect(RESERVED_IDS).toContain(oldId)
    }
  })

  it('maps former built-in ids to the remaining built-in themes and frees their ids', () => {
    const targets = [SYSTEM_THEME_ID, ...BUILTIN_THEME_IDS]
    for (const [oldId, newId] of Object.entries(REMOVED_BUILTIN_THEME_IDS)) {
      expect(BUILTIN_THEME_IDS).not.toContain(oldId)
      expect(RESERVED_IDS).not.toContain(oldId)
      expect(targets).toContain(newId)
    }
  })

  it('uses unique token names', () => {
    const names = TOKEN_DEFINITIONS.map((token) => token.name)
    expect(new Set(names).size).toBe(names.length)
  })

  it('keeps the token tables in docs/themes.md in sync with the registry', () => {
    const docs = readFile(path.resolve(process.cwd(), 'docs/themes.md'))
    expect(sectionBetween(docs, '<!-- color-tokens:start -->', '<!-- color-tokens:end -->')).toBe(generateColorTokensTable())
    expect(sectionBetween(docs, '<!-- metric-tokens:start -->', '<!-- metric-tokens:end -->')).toBe(generateMetricTokensTable())
  })
})
