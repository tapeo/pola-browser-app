import { app, shell } from 'electron'
import type { DefaultBrowserDriver } from './platform'

export const WINDOWS_DEFAULT_APPS_APP_URL = 'ms-settings:defaultapps?registeredAppUser=Pola'
export const WINDOWS_DEFAULT_APPS_FALLBACK_URL = 'ms-settings:defaultapps'

export interface Win32DefaultBrowserDeps {
  setProtocolClient(scheme: 'http' | 'https'): boolean
  openExternal(url: string): Promise<void>
}

function defaultDeps(): Win32DefaultBrowserDeps {
  return {
    setProtocolClient: (scheme) => app.setAsDefaultProtocolClient(scheme),
    openExternal: (url) => shell.openExternal(url)
  }
}

export function createWin32DefaultBrowserDriver(
  deps: Win32DefaultBrowserDeps = defaultDeps()
): DefaultBrowserDriver {
  return {
    isInApplicationsFolder() {
      return true
    },
    isDefaultBrowser() {
      return app.isDefaultProtocolClient('http') && app.isDefaultProtocolClient('https')
    },
    async setAsDefaultProtocols() {
      try {
        deps.setProtocolClient('http')
        deps.setProtocolClient('https')
      } catch {}
      try {
        await deps.openExternal(WINDOWS_DEFAULT_APPS_APP_URL)
        return true
      } catch {
        try {
          await deps.openExternal(WINDOWS_DEFAULT_APPS_FALLBACK_URL)
          return true
        } catch {
          return false
        }
      }
    }
  }
}

export const win32DefaultBrowserDriver: DefaultBrowserDriver = createWin32DefaultBrowserDriver()
