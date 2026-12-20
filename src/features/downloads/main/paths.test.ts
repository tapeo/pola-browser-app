import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { reservedPathKey, resolveUniqueDownloadPath } from './paths'

describe('reservedPathKey', () => {
  it('normalizes case on Windows and preserves case on POSIX', () => {
    expect(reservedPathKey('C:\\Users\\Me\\Report.PDF', 'win32')).toBe('c:\\users\\me\\report.pdf')
    expect(reservedPathKey('/Users/Me/Report.PDF', 'darwin')).toBe('/Users/Me/Report.PDF')
    expect(reservedPathKey('/home/me/Report.PDF', 'linux')).toBe('/home/me/Report.PDF')
  })
})

describe('resolveUniqueDownloadPath', () => {
  it('avoids case-insensitive collisions against reserved paths on Windows', () => {
    const dir = '/downloads'
    const reserved = new Set<string>([reservedPathKey(path.join(dir, 'Report.pdf'), 'win32')])
    const next = resolveUniqueDownloadPath(dir, 'report.pdf', 'win32', reserved, () => false)
    expect(next).toBe(path.join(dir, 'report (1).pdf'))
  })

  it('sanitizes Windows reserved names and illegal characters', () => {
    const dir = '/downloads'
    const next = resolveUniqueDownloadPath(dir, 'CON.txt', 'win32', new Set(), () => false)
    expect(next).toBe(path.join(dir, '_CON.txt'))

    const cleaned = resolveUniqueDownloadPath(dir, 'a:b*c?.txt ', 'win32', new Set(), () => false)
    expect(cleaned).toBe(path.join(dir, 'a_b_c_.txt'))
  })

  it('keeps distinct-case filenames separate on POSIX', () => {
    const dir = '/downloads'
    const reserved = new Set<string>([reservedPathKey(path.join(dir, 'Report.pdf'), 'darwin')])
    const next = resolveUniqueDownloadPath(dir, 'report.pdf', 'darwin', reserved, () => false)
    expect(next).toBe(path.join(dir, 'report.pdf'))
  })
})
