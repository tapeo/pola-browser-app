import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { buildChangelogEntries, formatReleaseMonth, writeChangelogFile } from './release-changelog.mjs'

describe('site changelog file', () => {
  let dir: string

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-changelog-'))
  })

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true })
  })

  it('formats a release month in English', () => {
    expect(formatReleaseMonth('2026-12-29T10:00:00Z')).toBe('December 2026')
  })

  it('lists the grouped notes newer than 1.10.0, newest first', () => {
    fs.writeFileSync(path.join(dir, '1.10.0.md'), 'Old summary\n\n- Old item\n')
    fs.writeFileSync(
      path.join(dir, '1.11.0.md'),
      'Pola 1.11.0 adds tabs.\n\n## Tabs\n- Tabs at the top\n\n## Known limits\n- Windows is unsigned\n'
    )
    fs.writeFileSync(
      path.join(dir, '1.12.0.md'),
      'Pola 1.12.0 adds notes.\n\n## Notes\n- Notes at the top\n'
    )
    fs.writeFileSync(path.join(dir, 'README.md'), 'Not a release')
    const entries = buildChangelogEntries({ notesDir: dir, getDate: () => '2026-12-29T10:00:00Z' })
    expect(entries.map((entry) => entry.version)).toEqual(['1.12.0', '1.11.0'])
    expect(entries[1]).toEqual({
      version: '1.11.0',
      date: 'December 2026',
      summary: 'Pola 1.11.0 adds tabs.',
      groups: [{ title: 'Tabs', items: ['Tabs at the top'] }],
      limits: ['Windows is unsigned']
    })
    const output = path.join(os.tmpdir(), `pola-changelog-${process.pid}.json`)
    expect(writeChangelogFile({ notesDir: dir, outputPath: output, getDate: () => '2026-12-29T10:00:00Z' })).toHaveLength(2)
    expect(JSON.parse(fs.readFileSync(output, 'utf8'))).toHaveLength(2)
    fs.rmSync(output)
  })
})
