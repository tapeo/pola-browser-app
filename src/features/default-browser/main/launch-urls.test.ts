import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'
import { LaunchUrlQueue, isRejectedLaunchScheme, toFileUrl, toIncomingUrl, toLaunchUrl } from './launch-urls'

const temporaryFiles: string[] = []

function createTemporaryFile(name: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-launch-urls-'))
  const file = path.join(dir, name)
  fs.writeFileSync(file, '<!doctype html><title>Local</title>')
  temporaryFiles.push(dir)
  return file
}

afterEach(() => {
  for (const dir of temporaryFiles.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

describe('toIncomingUrl', () => {
  it('accepts http, https and file URLs', () => {
    expect(toIncomingUrl('https://a.b/x')).toBe('https://a.b/x')
    expect(toIncomingUrl('http://example.com')).toBe('http://example.com/')
    expect(toIncomingUrl('file:///tmp/page.html')).toBe('file:///tmp/page.html')
  })

  it('accepts only pola links that add a gallery theme', () => {
    expect(toIncomingUrl('pola://themes/fjord')).toBe('pola://themes/fjord')
    expect(toIncomingUrl('pola://themes/fjord/')).toBe('pola://themes/fjord')
    expect(toIncomingUrl('pola://themes/fjord?x=1')).toBeNull()
    expect(toIncomingUrl('pola://themes/Fjord')).toBeNull()
    expect(toIncomingUrl('pola://settings')).toBeNull()
    expect(toIncomingUrl('pola:fjord')).toBeNull()
  })

  it('rejects other schemes and invalid input', () => {
    expect(toIncomingUrl('mailto:person@example.com')).toBeNull()
    expect(toIncomingUrl('file:///')).toBeNull()
    expect(toIncomingUrl('https://')).toBeNull()
    expect(toIncomingUrl('')).toBeNull()
    expect(toIncomingUrl('not a url')).toBeNull()
  })
})

describe('toFileUrl', () => {
  it('converts an existing file path to a file URL', () => {
    const file = createTemporaryFile('report.html')
    expect(toFileUrl(file)).toBe(pathToFileURL(file).href)
  })

  it('rejects missing files, directories and flags', () => {
    const file = createTemporaryFile('report.html')
    expect(toFileUrl(path.join(path.dirname(file), 'missing.html'))).toBeNull()
    expect(toFileUrl(path.dirname(file))).toBeNull()
    expect(toFileUrl('--flag')).toBeNull()
    expect(toFileUrl('')).toBeNull()
  })
})

describe('toLaunchUrl', () => {
  it('accepts URLs and local files', () => {
    const file = createTemporaryFile('report.html')
    expect(toLaunchUrl('https://a.b/x')).toBe('https://a.b/x')
    expect(toLaunchUrl(file)).toBe(pathToFileURL(file).href)
    expect(toLaunchUrl(path.basename(file), path.dirname(file))).toBe(pathToFileURL(file).href)
  })

  it('rejects other schemes and non-files', () => {
    const file = createTemporaryFile('report.html')
    expect(toLaunchUrl('mailto:person@example.com')).toBeNull()
    expect(toLaunchUrl(path.join(path.dirname(file), 'missing.html'))).toBeNull()
    expect(toLaunchUrl('--flag')).toBeNull()
  })

  it('treats Windows drive paths as files rather than unknown URL schemes', () => {
    expect(isRejectedLaunchScheme('C:\\Users\\mario\\report.html')).toBe(false)
    expect(isRejectedLaunchScheme('d:/notes/index.html')).toBe(false)
    expect(isRejectedLaunchScheme('mailto:person@example.com')).toBe(true)

    const seen: string[] = []
    const resolved = toLaunchUrl('C:\\Users\\mario\\report.html', '/working/dir', (candidate) => {
      seen.push(candidate)
      return 'file:///C:/Users/mario/report.html'
    })
    expect(resolved).toBe('file:///C:/Users/mario/report.html')
    expect(seen).toEqual(['C:\\Users\\mario\\report.html'])
  })
})

describe('LaunchUrlQueue', () => {
  it('holds URLs until ready and opens them in order', () => {
    const queue = new LaunchUrlQueue()
    const opened: string[] = []
    queue.push('https://one.example/a')
    queue.push('mailto:person@example.com')
    queue.push('file:///tmp/page.html')
    queue.push('https://two.example/b')
    expect(opened).toEqual([])
    queue.markReady((url) => opened.push(url))
    expect(opened).toEqual(['https://one.example/a', 'file:///tmp/page.html', 'https://two.example/b'])
  })

  it('opens URLs immediately after ready', () => {
    const queue = new LaunchUrlQueue()
    const opened: string[] = []
    queue.markReady((url) => opened.push(url))
    queue.push('https://three.example/c')
    expect(opened).toEqual(['https://three.example/c'])
  })
})
