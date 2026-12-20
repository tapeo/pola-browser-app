import { systemPreferences } from 'electron'

export type SystemColorName = Parameters<typeof systemPreferences.getColor>[0]

export function readSystemColor(name: SystemColorName, fallback: string): string {
  try {
    const value = systemPreferences.getColor(name)
    if (value) {
      return value
    }
  } catch {
    return fallback
  }
  return fallback
}

export function readAccentColor(): string | null {
  try {
    return systemPreferences.getAccentColor()
  } catch {
    return null
  }
}
