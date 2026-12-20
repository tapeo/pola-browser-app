const GIB = 1024 * 1024 * 1024
const HIGH_BYTES = 2 * GIB
const CRITICAL_BYTES = 4 * GIB

export type MemoryLevel = 'normal' | 'high' | 'critical'

export function formatMemory(bytes: number): string {
  if (bytes >= GIB) {
    const value = (bytes / GIB).toFixed(1)
    return `${value} GB`
  }
  const megabytes = Math.round(bytes / (1024 * 1024))
  return `${megabytes} MB`
}

export function memoryLevel(bytes: number): MemoryLevel {
  if (bytes >= CRITICAL_BYTES) {
    return 'critical'
  }
  if (bytes >= HIGH_BYTES) {
    return 'high'
  }
  return 'normal'
}
