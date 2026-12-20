import { resolvePlatform, type PolaPlatform } from '@/shared/common/platform'
import { darwinDefaultBrowserDriver } from './platform.darwin'
import { win32DefaultBrowserDriver } from './platform.win32'
import { app } from 'electron'

export interface DefaultBrowserDriver {
  isInApplicationsFolder(): boolean
  setAsDefaultProtocols(): boolean | Promise<boolean>
}

const linuxDefaultBrowserDriver: DefaultBrowserDriver = {
  isInApplicationsFolder() {
    return true
  },
  setAsDefaultProtocols() {
    const httpRegistered = app.setAsDefaultProtocolClient('http')
    const httpsRegistered = app.setAsDefaultProtocolClient('https')
    return httpRegistered && httpsRegistered
  }
}

const DRIVERS: Record<PolaPlatform, DefaultBrowserDriver> = {
  darwin: darwinDefaultBrowserDriver,
  win32: win32DefaultBrowserDriver,
  linux: linuxDefaultBrowserDriver
}

export function defaultBrowserDriverFor(platform: PolaPlatform): DefaultBrowserDriver {
  return DRIVERS[platform]
}

export const defaultBrowserDriver = defaultBrowserDriverFor(resolvePlatform(process.platform))
