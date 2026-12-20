import { app } from 'electron'
import type { DefaultBrowserDriver } from './platform'

export const win32DefaultBrowserDriver: DefaultBrowserDriver = {
  isInApplicationsFolder() {
    return true
  },
  setAsDefaultProtocols() {
    const httpRegistered = app.setAsDefaultProtocolClient('http')
    const httpsRegistered = app.setAsDefaultProtocolClient('https')
    return httpRegistered && httpsRegistered
  }
}
