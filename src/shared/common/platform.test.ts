import { describe, expect, it } from 'vitest'
import {
  isWindowsDrivePath,
  platformCapabilities,
  platformCopy,
  resolvePlatform,
  sanitizeFilename
} from './platform'

describe('resolvePlatform', () => {
  it('keeps known platforms', () => {
    expect(resolvePlatform('darwin')).toBe('darwin')
    expect(resolvePlatform('win32')).toBe('win32')
    expect(resolvePlatform('linux')).toBe('linux')
  })

  it('falls back to linux for unknown values', () => {
    expect(resolvePlatform('freebsd')).toBe('linux')
    expect(resolvePlatform('')).toBe('linux')
  })
})

describe('platformCapabilities', () => {
  it('describes macOS and Windows differences', () => {
    expect(platformCapabilities('darwin')).toEqual({
      windowControlsSide: 'left',
      hasTopTitleBar: false,
      hasGlobalMenuBar: true,
      supportsSafariImport: true,
      supportsArcImport: true,
      primaryModifier: 'Cmd'
    })
    expect(platformCapabilities('win32')).toEqual({
      windowControlsSide: 'right',
      hasTopTitleBar: true,
      hasGlobalMenuBar: false,
      supportsSafariImport: false,
      supportsArcImport: true,
      primaryModifier: 'Ctrl'
    })
    expect(platformCapabilities('linux')).toEqual({
      windowControlsSide: 'right',
      hasTopTitleBar: true,
      hasGlobalMenuBar: false,
      supportsSafariImport: false,
      supportsArcImport: false,
      primaryModifier: 'Ctrl'
    })
  })
})

describe('platformCopy', () => {
  it('uses OS-specific terms', () => {
    expect(platformCopy('darwin')).toEqual({
      osName: 'macOS',
      deviceNoun: 'this Mac',
      fileManager: 'Finder',
      systemSettings: 'System Settings',
      taskMonitor: 'Activity Monitor'
    })
    expect(platformCopy('win32')).toEqual({
      osName: 'Windows',
      deviceNoun: 'this PC',
      fileManager: 'Explorer',
      systemSettings: 'Windows Settings',
      taskMonitor: 'Task Manager'
    })
  })
})

describe('isWindowsDrivePath', () => {
  it('matches drive letter paths only', () => {
    expect(isWindowsDrivePath('C:\\Users\\mario\\page.html')).toBe(true)
    expect(isWindowsDrivePath('d:/notes.txt')).toBe(true)
    expect(isWindowsDrivePath('https://example.com')).toBe(false)
    expect(isWindowsDrivePath('C:relative.txt')).toBe(false)
    expect(isWindowsDrivePath('/Users/mario/page.html')).toBe(false)
  })
})

describe('sanitizeFilename', () => {
  it('keeps macOS behavior', () => {
    expect(sanitizeFilename('report.pdf', 'darwin')).toBe('report.pdf')
    expect(sanitizeFilename('a/b\\c.txt', 'darwin')).toBe('a_b_c.txt')
    expect(sanitizeFilename('...hidden', 'darwin')).toBe('hidden')
    expect(sanitizeFilename('...', 'darwin')).toBe('download')
  })

  it('applies Windows illegal characters and trailing dots', () => {
    expect(sanitizeFilename('a<b>c:d"e/f\\g|h?i*j.txt', 'win32')).toBe('a_b_c_d_e_f_g_h_i_j.txt')
    expect(sanitizeFilename('notes.txt... ', 'win32')).toBe('notes.txt')
    expect(sanitizeFilename('tab\there.txt', 'win32')).toBe('tab_here.txt')
  })

  it('escapes Windows reserved names and empty results', () => {
    expect(sanitizeFilename('CON.txt', 'win32')).toBe('_CON.txt')
    expect(sanitizeFilename('nul', 'win32')).toBe('_nul')
    expect(sanitizeFilename('COM1', 'win32')).toBe('_COM1')
    expect(sanitizeFilename('printer.log', 'win32')).toBe('printer.log')
    expect(sanitizeFilename('...', 'win32')).toBe('download')
    expect(sanitizeFilename('', 'win32')).toBe('download')
  })
})
