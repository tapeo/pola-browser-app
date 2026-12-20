import type { ShellWindowDriver } from './platform'

export const win32ShellWindowDriver: ShellWindowDriver = {
  mainWindowChromeOptions() {
    return {}
  },
  auxiliaryWindowChromeOptions() {
    return {}
  },
  applySidebarTrafficLights() {
    return
  }
}
