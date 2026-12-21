import type { DrmBrowserOption } from '@/shared/common/types'
import { isWebUrl, type DrmBrowserIcons } from '../shared/contract'
import type { DrmBrowserDriver } from './platform'

export function isPolaBrowser(browser: DrmBrowserOption): boolean {
  const id = browser.id.trim().toLowerCase()
  const name = browser.name.trim().toLowerCase()
  if (id === 'pola' || id.startsWith('pola-')) {
    return true
  }
  if (name === 'pola' || name === 'pola dev' || name === 'pola browser' || name === 'pola dev browser') {
    return true
  }
  return false
}

export function selectableBrowsers(driver: DrmBrowserDriver): DrmBrowserOption[] {
  const result: DrmBrowserOption[] = []
  const seen = new Set<string>()
  for (const browser of driver.availableBrowsers()) {
    if (!browser.id || !browser.name) {
      continue
    }
    if (seen.has(browser.id)) {
      continue
    }
    if (isPolaBrowser(browser)) {
      continue
    }
    seen.add(browser.id)
    result.push({ id: browser.id, name: browser.name })
  }
  return result
}

export async function openWarningUrlInOtherBrowser(
  driver: DrmBrowserDriver,
  browserId: string,
  url: string
): Promise<boolean> {
  if (!isWebUrl(url)) {
    return false
  }
  const wanted = browserId.trim()
  if (!wanted) {
    return false
  }
  let selected: DrmBrowserOption | null = null
  for (const browser of selectableBrowsers(driver)) {
    if (browser.id === wanted) {
      selected = browser
      break
    }
  }
  if (!selected) {
    return false
  }
  try {
    return await driver.openInBrowser(selected.id, url)
  } catch {
    return false
  }
}

export async function loadBrowserIcons(
  driver: DrmBrowserDriver,
  loadIcon: (appPath: string) => Promise<string>
): Promise<DrmBrowserIcons> {
  const icons: DrmBrowserIcons = {}
  await Promise.all(
    selectableBrowsers(driver).map(async (browser) => {
      const appPath = driver.iconPath(browser.id)
      if (!appPath) {
        return
      }
      try {
        icons[browser.id] = await loadIcon(appPath)
      } catch {
        return
      }
    })
  )
  return icons
}
