import { describe, expect, it } from 'vitest'
import { dirPathFromFilePath, folderNameFromPath, formatBytes, formatDuration, formatVisits, tildifyPath } from './format'

describe('formatBytes', () => {
  it('formats bytes, kilobytes, megabytes and gigabytes', () => {
    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(1024)).toBe('1.0 KB')
    expect(formatBytes(1024 * 1024 * 3.25)).toBe('3.3 MB')
    expect(formatBytes(1024 * 1024 * 1024 * 2)).toBe('2.0 GB')
  })

  it('treats negative and non-finite values as zero', () => {
    expect(formatBytes(-5)).toBe('0 B')
    expect(formatBytes(Number.NaN)).toBe('0 B')
  })
})

describe('folderNameFromPath', () => {
  it('returns the parent folder of a file path', () => {
    expect(folderNameFromPath('/Users/me/Downloads/notes.txt')).toBe('Downloads')
    expect(folderNameFromPath('/Users/me/Desktop/Reports/summary.pdf')).toBe('Reports')
  })

  it('handles root, relative and trailing separators', () => {
    expect(folderNameFromPath('/file.txt')).toBe('/')
    expect(folderNameFromPath('file.txt')).toBe('')
    expect(folderNameFromPath('')).toBe('')
    expect(folderNameFromPath('/Users/me/Downloads/')).toBe('me')
    expect(folderNameFromPath('/Users/me/Downloads/notes.txt/')).toBe('Downloads')
    expect(folderNameFromPath('C:\\Users\\me\\Downloads\\notes.txt')).toBe('Downloads')
  })
})

describe('dirPathFromFilePath', () => {
  it('returns the directory that contains the file', () => {
    expect(dirPathFromFilePath('/Users/me/Downloads/notes.txt')).toBe('/Users/me/Downloads')
    expect(dirPathFromFilePath('/file.txt')).toBe('/')
    expect(dirPathFromFilePath('file.txt')).toBe('')
    expect(dirPathFromFilePath('')).toBe('')
    expect(dirPathFromFilePath('/Users/me/Downloads/notes.txt/')).toBe('/Users/me/Downloads')
    expect(dirPathFromFilePath('C:\\Users\\me\\Downloads\\notes.txt')).toBe('C:\\Users\\me\\Downloads')
  })
})

describe('formatDuration', () => {
  it('formats time in hours and minutes', () => {
    expect(formatDuration(0)).toBe('0m')
    expect(formatDuration(-5)).toBe('0m')
    expect(formatDuration(30000)).toBe('<1m')
    expect(formatDuration(59000)).toBe('<1m')
    expect(formatDuration(60000)).toBe('1m')
    expect(formatDuration(59 * 60000)).toBe('59m')
    expect(formatDuration(60 * 60000)).toBe('1h')
    expect(formatDuration(125 * 60000)).toBe('2h 5m')
    expect(formatDuration(143 * 60 * 60000 + 10 * 60000)).toBe('143h 10m')
  })
})

describe('formatVisits', () => {
  it('formats visit counts with a singular and plural label', () => {
    expect(formatVisits(0)).toBe('0 visits')
    expect(formatVisits(1)).toBe('1 visit')
    expect(formatVisits(2)).toBe('2 visits')
  })
})

describe('tildifyPath', () => {
  it('replaces the home prefix with a tilde', () => {
    expect(tildifyPath('/Users/me/Downloads', '/Users/me')).toBe('~/Downloads')
    expect(tildifyPath('/Users/me', '/Users/me')).toBe('~')
    expect(tildifyPath('/Volumes/Other', '/Users/me')).toBe('/Volumes/Other')
  })

  it('returns empty or home-less values unchanged', () => {
    expect(tildifyPath('', '/Users/me')).toBe('')
    expect(tildifyPath('/Users/me/Downloads', '')).toBe('/Users/me/Downloads')
  })

  it('handles Windows backslash paths and case-insensitive home prefixes', () => {
    expect(tildifyPath('C:\\Users\\me\\Downloads', 'C:\\Users\\me')).toBe('~\\Downloads')
    expect(tildifyPath('c:\\users\\me\\Downloads', 'C:\\Users\\me')).toBe('~\\Downloads')
    expect(tildifyPath('C:\\Users\\me', 'C:\\Users\\me')).toBe('~')
    expect(tildifyPath('C:\\Users\\me\\Downloads', 'C:\\Users\\me\\')).toBe('~\\Downloads')
    expect(tildifyPath('C:\\Users\\me2\\Downloads', 'C:\\Users\\me')).toBe('C:\\Users\\me2\\Downloads')
    expect(tildifyPath('D:\\Downloads', 'C:\\Users\\me')).toBe('D:\\Downloads')
  })
})
