import { nativeImage, type NativeImage } from 'electron'

import { icoToPng } from '@/shared/main/ico'

export function decodeFavicon(buffer: Buffer): NativeImage | null {
  const direct = nativeImage.createFromBuffer(buffer)
  if (!direct.isEmpty()) {
    return direct
  }
  const png = icoToPng(buffer)
  if (!png) {
    return null
  }
  const converted = nativeImage.createFromBuffer(png)
  if (converted.isEmpty()) {
    return null
  }
  return converted
}
