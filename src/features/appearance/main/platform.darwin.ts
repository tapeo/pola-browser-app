import { systemPreferences } from 'electron'
import type { AppearanceDriver } from './platform'
import { readAccentColor, readSystemColor } from './system-color'

export const darwinAppearanceDriver: AppearanceDriver = {
  systemColor(name, fallback) {
    return readSystemColor(name, fallback)
  },
  accentColor() {
    return readAccentColor()
  },
  subscribeColorChanges(onChange) {
    let ids: number[] = []
    try {
      ids = [
        systemPreferences.subscribeNotification('AppleColorPreferencesChangedNotification', onChange),
        systemPreferences.subscribeNotification('AppleInterfaceThemeChangedNotification', onChange)
      ]
    } catch {
      ids = []
    }
    return () => {
      for (const id of ids) {
        try {
          systemPreferences.unsubscribeNotification(id)
        } catch {
          continue
        }
      }
    }
  }
}
