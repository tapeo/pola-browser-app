import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

import { DEFAULT_SIDEBAR_ORDER, HIDEABLE_PART_NAMES, SIDEBAR_BLOCK_NAMES } from '@/shared/common/themeLayout'

import { PART_NAMES, PART_STATES, WINDOW_NAMES } from './tokens'

const SRC_DIR = path.resolve(process.cwd(), 'src')
const RENDERER_DIR = path.join(SRC_DIR, 'app', 'renderer')

function listFiles(dir: string, suffix: string): string[] {
  const result: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      result.push(...listFiles(full, suffix))
      continue
    }
    if (entry.name.endsWith(suffix)) {
      result.push(full)
    }
  }
  return result
}

describe('stable theme CSS hooks', () => {
  it('renders every part name as data-part in a tsx component', () => {
    const sources = listFiles(SRC_DIR, '.tsx').map((file) => fs.readFileSync(file, 'utf8')).join('\n')
    for (const part of PART_NAMES) {
      expect(sources, `missing data-part="${part}"`).toContain(`data-part="${part}"`)
    }
    for (const state of PART_STATES) {
      expect(sources, `missing data-${state.name} state`).toContain(`data-${state.name}=`)
    }
  })

  it('keeps sidebar blocks, hideable parts and state parts inside the part registry', () => {
    for (const block of SIDEBAR_BLOCK_NAMES) {
      expect(PART_NAMES.includes(block), `unknown sidebar block ${block}`).toBe(true)
    }
    for (const part of HIDEABLE_PART_NAMES) {
      expect(PART_NAMES.includes(part), `unknown hideable part ${part}`).toBe(true)
    }
    for (const state of PART_STATES) {
      for (const part of state.parts) {
        expect(PART_NAMES.includes(part), `state ${state.name} lists unknown part ${part}`).toBe(true)
      }
    }
  })

  it('renders every sidebar block in Sidebar.tsx', () => {
    const sidebarSource = fs.readFileSync(path.join(SRC_DIR, 'app', 'renderer', 'sidebar', 'Sidebar.tsx'), 'utf8')
    for (const block of SIDEBAR_BLOCK_NAMES) {
      expect(sidebarSource, `Sidebar.tsx does not handle block ${block}`).toContain(`block === '${block}'`)
    }
    for (const block of DEFAULT_SIDEBAR_ORDER) {
      expect(SIDEBAR_BLOCK_NAMES.includes(block)).toBe(true)
    }
  })

  it('marks every theme window html with a known data-window', () => {
    const htmlFiles = listFiles(RENDERER_DIR, 'index.html')
    const seen: string[] = []
    for (const htmlFile of htmlFiles) {
      const dir = path.dirname(htmlFile)
      const rendererSources = [...listFiles(dir, '.tsx'), ...listFiles(dir, '.ts')]
        .map((file) => fs.readFileSync(file, 'utf8'))
        .join('\n')
      const html = fs.readFileSync(htmlFile, 'utf8')
      const match = /data-window="([^"]+)"/.exec(html)
      if (!rendererSources.includes('useThemeStyles') && !rendererSources.includes('applyThemeView')) {
        expect(match, `${path.relative(SRC_DIR, htmlFile)} should not set data-window`).toBeNull()
        continue
      }
      expect(match, `${path.relative(SRC_DIR, htmlFile)} needs data-window`).not.toBeNull()
      const name = match ? match[1] : ''
      expect(WINDOW_NAMES.includes(name as (typeof WINDOW_NAMES)[number]), `unknown window: ${name}`).toBe(true)
      seen.push(name)
    }
    expect(seen.sort()).toEqual([...WINDOW_NAMES].sort())
  })
})
