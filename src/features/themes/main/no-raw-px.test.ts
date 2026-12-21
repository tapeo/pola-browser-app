import fs from 'node:fs'
import path from 'node:path'

import { describe, expect, it } from 'vitest'

const SRC_DIR = path.resolve(process.cwd(), 'src')
const GENERATED_FILES = new Set([
  path.join(SRC_DIR, 'shared', 'renderer', 'ui', 'tokens.generated.css')
])

function listCssFiles(dir: string): string[] {
  const result: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      result.push(...listCssFiles(full))
      continue
    }
    if (entry.name.endsWith('.css') && !GENERATED_FILES.has(full)) {
      result.push(full)
    }
  }
  return result
}

function stripComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '')
}

function stripEnvFallbacks(text: string): string {
  return text.replace(/env\([^()]*(?:\([^()]*\)[^()]*)*\)/g, '')
}

function declarationLines(css: string): string[] {
  const lines = stripComments(css).split('\n')
  const result: string[] = []
  for (const line of lines) {
    const trimmed = line.trim()
    if (trimmed.startsWith('@media')) {
      continue
    }
    result.push(line)
  }
  return result
}

describe('feature styles', () => {
  it('uses design tokens instead of raw px values', () => {
    const problems: string[] = []
    for (const file of listCssFiles(SRC_DIR)) {
      const lines = declarationLines(stripEnvFallbacks(fs.readFileSync(file, 'utf8')))
      for (let index = 0; index < lines.length; index += 1) {
        const match = /(?<![\w-])(\d*\.?\d+)px\b/.exec(lines[index])
        if (match) {
          problems.push(`${path.relative(process.cwd(), file)}:${index + 1}: ${lines[index].trim()}`)
        }
      }
    }
    expect(problems).toEqual([])
  })
})
