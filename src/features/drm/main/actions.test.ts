import { describe, expect, it } from 'vitest'

import type { DrmBrowserOption } from '@/shared/common/types'
import type { DrmBrowserDriver } from './platform'
import {
  isPolaBrowser,
  loadBrowserIcons,
  openWarningUrlInOtherBrowser,
  selectableBrowsers
} from './actions'

function fakeDriver(
  browsers: DrmBrowserOption[],
  outcome: { value: boolean; throws?: boolean } = { value: true }
): { driver: DrmBrowserDriver; opened: { browserId: string; url: string }[] } {
  const opened: { browserId: string; url: string }[] = []
  return {
    opened,
    driver: {
      availableBrowsers() {
        return browsers
      },
      iconPath(browserId) {
        if (browserId === 'chrome') {
          return null
        }
        return `/Applications/${browserId}.app`
      },
      async openInBrowser(browserId, url) {
        if (outcome.throws) {
          throw new Error('spawn failed')
        }
        opened.push({ browserId, url })
        return outcome.value
      }
    }
  }
}

const BROWSERS: DrmBrowserOption[] = [
  { id: 'safari', name: 'Safari' },
  { id: 'chrome', name: 'Google Chrome' }
]

describe('selectableBrowsers', () => {
  it('filters Pola, duplicates and incomplete entries', () => {
    const { driver } = fakeDriver([
      { id: 'pola', name: 'Pola' },
      { id: 'pola-dev', name: 'Pola Dev' },
      { id: 'chrome', name: 'Google Chrome' },
      { id: 'chrome', name: 'Google Chrome' },
      { id: 'safari', name: 'Pola Browser' },
      { id: '', name: 'Empty' },
      { id: 'firefox', name: 'Firefox' }
    ])
    expect(selectableBrowsers(driver)).toEqual([
      { id: 'chrome', name: 'Google Chrome' },
      { id: 'firefox', name: 'Firefox' }
    ])
  })

  it('identifies Pola by id or name', () => {
    expect(isPolaBrowser({ id: 'pola', name: 'Pola' })).toBe(true)
    expect(isPolaBrowser({ id: 'pola-dev', name: 'Pola Dev' })).toBe(true)
    expect(isPolaBrowser({ id: 'other', name: 'Pola Browser' })).toBe(true)
    expect(isPolaBrowser({ id: 'chrome', name: 'Google Chrome' })).toBe(false)
  })
})

describe('openWarningUrlInOtherBrowser', () => {
  it('opens the original url in the selected browser', async () => {
    const { driver, opened } = fakeDriver(BROWSERS)
    const result = await openWarningUrlInOtherBrowser(driver, 'chrome', 'https://www.netflix.com/watch/1')
    expect(result).toBe(true)
    expect(opened).toEqual([{ browserId: 'chrome', url: 'https://www.netflix.com/watch/1' }])
  })

  it('refuses unknown browsers, Pola and invalid urls', async () => {
    const { driver, opened } = fakeDriver([
      ...BROWSERS,
      { id: 'pola', name: 'Pola' }
    ])
    expect(await openWarningUrlInOtherBrowser(driver, 'pola', 'https://example.com/')).toBe(false)
    expect(await openWarningUrlInOtherBrowser(driver, 'unknown', 'https://example.com/')).toBe(false)
    expect(await openWarningUrlInOtherBrowser(driver, 'chrome', 'file:///tmp/page.html')).toBe(false)
    expect(await openWarningUrlInOtherBrowser(driver, 'chrome', 'https://example.com/')).toBe(true)
    expect(opened).toEqual([{ browserId: 'chrome', url: 'https://example.com/' }])
  })

  it('returns false when the platform cannot spawn or the browser fails', async () => {
    const failed = fakeDriver(BROWSERS, { value: false })
    expect(await openWarningUrlInOtherBrowser(failed.driver, 'safari', 'https://example.com/')).toBe(false)
    const thrown = fakeDriver(BROWSERS, { value: true, throws: true })
    expect(await openWarningUrlInOtherBrowser(thrown.driver, 'safari', 'https://example.com/')).toBe(false)
  })
})

describe('loadBrowserIcons', () => {
  it('returns icons for browsers with an app path', async () => {
    const { driver } = fakeDriver(BROWSERS)
    expect(await loadBrowserIcons(driver, async (appPath) => `icon:${appPath}`)).toEqual({
      safari: 'icon:/Applications/safari.app'
    })
  })

  it('leaves out icons that fail to load', async () => {
    const { driver } = fakeDriver(BROWSERS)
    const icons = await loadBrowserIcons(driver, async () => {
      throw new Error('no icon')
    })
    expect(icons).toEqual({})
  })
})
