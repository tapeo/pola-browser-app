import { describe, expect, it } from 'vitest'

import { drmBrowserDriverFor, createLinuxDrmBrowserDriver } from './platform'
import { createDarwinDrmBrowserDriver } from './platform.darwin'
import { createWin32DrmBrowserDriver } from './platform.win32'

describe('drmBrowserDriverFor', () => {
  it('selects a driver for darwin, win32 and linux', () => {
    expect(drmBrowserDriverFor('darwin')).toBeDefined()
    expect(drmBrowserDriverFor('win32')).toBeDefined()
    expect(drmBrowserDriverFor('linux')).toBeDefined()
  })
})

describe('darwin DRM browser driver', () => {
  it('lists installed browsers, skips Pola and opens the selected bundle', async () => {
    const existing = new Set([
      '/Applications/Safari.app',
      '/Applications/Google Chrome.app',
      '/Applications/Pola.app',
      '/Applications/Pola Dev.app',
      '/Users/tester/Applications/Firefox.app'
    ])
    const opened: { appPath: string; url: string }[] = []
    const driver = createDarwinDrmBrowserDriver({
      homeDir: () => '/Users/tester',
      execPath: '/Applications/Pola.app/Contents/MacOS/Pola',
      fileExists: (candidate) => existing.has(candidate),
      openApp: async (appPath, url) => {
        opened.push({ appPath, url })
        return true
      }
    })
    expect(driver.availableBrowsers()).toEqual([
      { id: 'safari', name: 'Safari' },
      { id: 'chrome', name: 'Google Chrome' },
      { id: 'firefox', name: 'Firefox' }
    ])
    expect(await driver.openInBrowser('chrome', 'https://www.netflix.com/watch/1')).toBe(true)
    expect(opened).toEqual([{ appPath: '/Applications/Google Chrome.app', url: 'https://www.netflix.com/watch/1' }])
    expect(await driver.openInBrowser('pola', 'https://example.com/')).toBe(false)
    expect(await driver.openInBrowser('firefox', 'https://example.com/')).toBe(true)
  })

  it('skips the bundle of the running executable even when its name is not Pola', () => {
    const existing = new Set(['/Applications/Chromium.app', '/Applications/Firefox.app'])
    const driver = createDarwinDrmBrowserDriver({
      homeDir: () => '/Users/tester',
      execPath: '/Applications/Chromium.app/Contents/MacOS/Chromium',
      fileExists: (candidate) => existing.has(candidate),
      openApp: async () => true
    })
    expect(driver.availableBrowsers()).toEqual([{ id: 'firefox', name: 'Firefox' }])
  })

  it('returns false when opening fails', async () => {
    const driver = createDarwinDrmBrowserDriver({
      homeDir: () => '/Users/tester',
      execPath: '/Applications/Pola.app/Contents/MacOS/Pola',
      fileExists: (candidate) => candidate === '/Applications/Safari.app',
      openApp: async () => {
        throw new Error('open failed')
      }
    })
    expect(await driver.openInBrowser('safari', 'https://example.com/')).toBe(false)
  })
})

describe('win32 DRM browser driver', () => {
  it('lists browsers from Program Files and LocalAppData and opens the selected executable', async () => {
    const env = {
      ProgramFiles: 'C:\\Program Files',
      'ProgramFiles(x86)': 'C:\\Program Files (x86)',
      LOCALAPPDATA: 'C:\\Users\\tester\\AppData\\Local'
    }
    const edge = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
    const chrome = 'C:\\Users\\tester\\AppData\\Local\\Google\\Chrome\\Application\\chrome.exe'
    const firefox = 'C:\\Program Files\\Mozilla Firefox\\firefox.exe'
    const existing = new Set([edge, chrome, firefox])
    const opened: { exePath: string; url: string }[] = []
    const driver = createWin32DrmBrowserDriver({
      env,
      execPath: 'C:\\Users\\tester\\Programs\\Pola\\pola.exe',
      fileExists: (candidate) => existing.has(candidate),
      openExecutable: async (exePath, url) => {
        opened.push({ exePath, url })
        return true
      }
    })
    expect(driver.availableBrowsers()).toEqual([
      { id: 'edge', name: 'Microsoft Edge' },
      { id: 'chrome', name: 'Google Chrome' },
      { id: 'firefox', name: 'Firefox' }
    ])
    expect(await driver.openInBrowser('chrome', 'https://www.netflix.com/watch/1')).toBe(true)
    expect(opened).toEqual([{ exePath: chrome, url: 'https://www.netflix.com/watch/1' }])
    expect(await driver.openInBrowser('pola', 'https://example.com/')).toBe(false)
  })

  it('skips the running executable path', () => {
    const chrome = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
    const driver = createWin32DrmBrowserDriver({
      env: { ProgramFiles: 'C:\\Program Files' },
      execPath: chrome,
      fileExists: (candidate) => candidate === chrome,
      openExecutable: async () => true
    })
    expect(driver.availableBrowsers()).toEqual([])
  })
})

describe('linux DRM browser driver', () => {
  it('discovers browsers on PATH, skips Pola and opens the selected executable', async () => {
    const pathEnv = '/usr/bin:/usr/local/bin'
    const existing = new Set([
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium',
      '/usr/bin/firefox',
      '/usr/bin/pola'
    ])
    const opened: { exePath: string; url: string }[] = []
    const driver = createLinuxDrmBrowserDriver({
      pathEnv,
      execPath: '/usr/bin/pola',
      isExecutable: (candidate) => existing.has(candidate),
      openExecutable: async (exePath, url) => {
        opened.push({ exePath, url })
        return true
      }
    })
    expect(driver.availableBrowsers()).toEqual([
      { id: 'chrome', name: 'Google Chrome' },
      { id: 'chromium', name: 'Chromium' },
      { id: 'firefox', name: 'Firefox' }
    ])
    expect(await driver.openInBrowser('chrome', 'https://www.netflix.com/watch/1')).toBe(true)
    expect(opened).toEqual([{ exePath: '/usr/bin/google-chrome-stable', url: 'https://www.netflix.com/watch/1' }])
    expect(await driver.openInBrowser('pola', 'https://example.com/')).toBe(false)
  })

  it('returns false when the executable cannot be launched', async () => {
    const driver = createLinuxDrmBrowserDriver({
      pathEnv: '/usr/bin',
      execPath: '/usr/bin/pola',
      isExecutable: (candidate) => candidate === '/usr/bin/firefox',
      openExecutable: async () => {
        throw new Error('spawn failed')
      }
    })
    expect(await driver.openInBrowser('firefox', 'https://example.com/')).toBe(false)
  })
})
