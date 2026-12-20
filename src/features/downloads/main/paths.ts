import fs from 'node:fs'
import path from 'node:path'
import { sanitizeFilename, type PolaPlatform } from '@/shared/common/platform'

export function reservedPathKey(filePath: string, platform: PolaPlatform): string {
  if (platform === 'win32') {
    return filePath.toLowerCase()
  }
  return filePath
}

export function resolveUniqueDownloadPath(
  dir: string,
  filename: string,
  platform: PolaPlatform,
  reservedKeys: ReadonlySet<string>,
  exists: (candidate: string) => boolean = fs.existsSync
): string {
  const safeName = sanitizeFilename(filename, platform)
  const parsed = path.parse(safeName)
  let candidate = path.join(dir, safeName)
  let counter = 1
  while (exists(candidate) || reservedKeys.has(reservedPathKey(candidate, platform))) {
    candidate = path.join(dir, `${parsed.name} (${counter})${parsed.ext}`)
    counter += 1
  }
  return candidate
}
