import { isWindowsDrivePath } from './platform'

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B'
  }
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  let decimals = 0
  if (unit !== 0) {
    decimals = 1
  }
  return `${value.toFixed(decimals)} ${units[unit]}`
}

export function folderNameFromPath(fullPath: string): string {
  if (!fullPath) {
    return ''
  }
  const trimmed = fullPath.replace(/[\\/]+$/, '')
  if (!trimmed) {
    return '/'
  }
  const parts = trimmed.split(/[\\/]/)
  if (parts.length < 2) {
    return ''
  }
  const parent = parts[parts.length - 2]
  if (!parent) {
    return '/'
  }
  return parent
}

export function dirPathFromFilePath(fullPath: string): string {
  if (!fullPath) {
    return ''
  }
  const trimmed = fullPath.replace(/[\\/]+$/, '')
  if (!trimmed) {
    return '/'
  }
  const index = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'))
  if (index < 0) {
    return ''
  }
  const dir = trimmed.slice(0, index).replace(/[\\/]+$/, '')
  if (!dir) {
    return '/'
  }
  return dir
}

export function formatDuration(ms: number): string {
  if (ms <= 0) {
    return '0m'
  }
  const totalMinutes = Math.floor(ms / 60000)
  if (totalMinutes === 0) {
    return '<1m'
  }
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  if (hours === 0) {
    return `${minutes}m`
  }
  if (minutes === 0) {
    return `${hours}h`
  }
  return `${hours}h ${minutes}m`
}

export function formatVisits(visits: number): string {
  if (visits === 1) {
    return '1 visit'
  }
  return `${visits} visits`
}

export function tildifyPath(target: string, home: string): string {
  if (!target || !home) {
    return target
  }
  const trimmedHome = home.replace(/[\\/]+$/, '')
  if (!trimmedHome) {
    return target
  }
  const windowsLike = isWindowsDrivePath(trimmedHome) || home.includes('\\')
  if (windowsLike) {
    const normHome = trimmedHome.replace(/\\/g, '/').toLowerCase()
    const normTarget = target.replace(/\\/g, '/').toLowerCase()
    if (normTarget === normHome) {
      return '~'
    }
    if (normTarget.startsWith(`${normHome}/`)) {
      return `~${target.slice(trimmedHome.length)}`
    }
    return target
  }
  if (target === trimmedHome) {
    return '~'
  }
  const prefix = `${trimmedHome}/`
  if (target.startsWith(prefix)) {
    return `~${target.slice(trimmedHome.length)}`
  }
  return target
}
