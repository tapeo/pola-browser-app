import type { AppearanceDriver } from './platform'
import { readAccentColor, readSystemColor } from './system-color'

export const win32AppearanceDriver: AppearanceDriver = {
  systemColor(name, fallback) {
    return readSystemColor(name, fallback)
  },
  accentColor() {
    return readAccentColor()
  },
  subscribeColorChanges() {
    return () => undefined
  }
}
