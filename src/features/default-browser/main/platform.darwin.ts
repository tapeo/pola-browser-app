import { app } from 'electron'
import type { DefaultBrowserDriver } from './platform'

export const darwinDefaultBrowserDriver: DefaultBrowserDriver = {
  isInApplicationsFolder() {
    return app.isInApplicationsFolder()
  },
  isDefaultBrowser() {
    return app.isDefaultProtocolClient('http') && app.isDefaultProtocolClient('https')
  },
  setAsDefaultProtocols() {
    const httpRegistered = app.setAsDefaultProtocolClient('http')
    const httpsRegistered = app.setAsDefaultProtocolClient('https')
    return httpRegistered && httpsRegistered
  }
}
