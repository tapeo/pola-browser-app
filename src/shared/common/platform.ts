import { translate, type Locale } from './i18n'

export type PolaPlatform = 'darwin' | 'win32' | 'linux'

export interface PlatformCapabilities {
  windowControlsSide: 'left' | 'right'
  hasTopTitleBar: boolean
  hasGlobalMenuBar: boolean
  supportsSafariImport: boolean
  supportsArcImport: boolean
  primaryModifier: 'Cmd' | 'Ctrl'
}

export interface PlatformCopy {
  osName: string
  deviceNoun: string
  fileManager: string
  systemSettings: string
  taskMonitor: string
}

const CAPABILITIES: Record<PolaPlatform, PlatformCapabilities> = {
  darwin: {
    windowControlsSide: 'left',
    hasTopTitleBar: false,
    hasGlobalMenuBar: true,
    supportsSafariImport: true,
    supportsArcImport: true,
    primaryModifier: 'Cmd'
  },
  win32: {
    windowControlsSide: 'right',
    hasTopTitleBar: true,
    hasGlobalMenuBar: false,
    supportsSafariImport: false,
    supportsArcImport: true,
    primaryModifier: 'Ctrl'
  },
  linux: {
    windowControlsSide: 'right',
    hasTopTitleBar: true,
    hasGlobalMenuBar: false,
    supportsSafariImport: false,
    supportsArcImport: false,
    primaryModifier: 'Ctrl'
  }
}

const COPY: Record<PolaPlatform, PlatformCopy> = {
  darwin: {
    osName: 'macOS',
    deviceNoun: 'this Mac',
    fileManager: 'Finder',
    systemSettings: 'System Settings',
    taskMonitor: 'Activity Monitor'
  },
  win32: {
    osName: 'Windows',
    deviceNoun: 'this PC',
    fileManager: 'Explorer',
    systemSettings: 'Windows Settings',
    taskMonitor: 'Task Manager'
  },
  linux: {
    osName: 'Linux',
    deviceNoun: 'this computer',
    fileManager: 'file manager',
    systemSettings: 'Settings',
    taskMonitor: 'System Monitor'
  }
}

const WINDOWS_RESERVED_NAME = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i
const WINDOWS_ILLEGAL_CHARS = /[<>:"/\\|?*\x00-\x1f]/g

export function resolvePlatform(raw: string): PolaPlatform {
  if (raw === 'darwin' || raw === 'win32' || raw === 'linux') {
    return raw
  }
  return 'linux'
}

export function platformCapabilities(platform: PolaPlatform): PlatformCapabilities {
  return CAPABILITIES[platform]
}

export function platformCopy(platform: PolaPlatform, locale: Locale = 'en'): PlatformCopy {
  if (locale === 'en') {
    return COPY[platform]
  }
  const copy = COPY[platform]
  return {
    osName: copy.osName,
    deviceNoun: translate(locale, copy.deviceNoun),
    fileManager: translate(locale, copy.fileManager),
    systemSettings: translate(locale, copy.systemSettings),
    taskMonitor: translate(locale, copy.taskMonitor)
  }
}

export function isWindowsDrivePath(value: string): boolean {
  return /^[a-zA-Z]:[\\/]/.test(value)
}

export function sanitizeFilename(name: string, platform: PolaPlatform): string {
  if (platform === 'win32') {
    return sanitizeWindowsFilename(name)
  }
  const sanitized = name.replace(/[/\\]/g, '_').replace(/^\.+/, '')
  if (!sanitized) {
    return 'download'
  }
  return sanitized
}

function sanitizeWindowsFilename(name: string): string {
  let sanitized = name.replace(WINDOWS_ILLEGAL_CHARS, '_').replace(/[ .]+$/, '')
  if (WINDOWS_RESERVED_NAME.test(sanitized)) {
    sanitized = `_${sanitized}`
  }
  sanitized = sanitized.replace(/^\.+/, '')
  if (!sanitized) {
    return 'download'
  }
  return sanitized
}
