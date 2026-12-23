import { nativeImage } from 'electron'
import type { NativeImage, Session } from 'electron'

const MAX_ICON_BYTES = 1024 * 1024
const ICON_TIMEOUT_MS = 3000

// Downloads a notification icon through the profile's session, so the site's cookies and the
// profile's proxy apply. Anything wrong with the icon only means no icon.
export async function loadNotificationIcon(profileSession: Session, url: string): Promise<NativeImage | undefined> {
  if (!/^https?:\/\//i.test(url)) {
    return undefined
  }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), ICON_TIMEOUT_MS)
  try {
    const response = await profileSession.fetch(url, { signal: controller.signal, credentials: 'omit' })
    if (!response.ok || !(response.headers.get('content-type') ?? '').toLowerCase().startsWith('image/')) {
      return undefined
    }
    const length = Number(response.headers.get('content-length') ?? '0')
    if (length > MAX_ICON_BYTES) {
      return undefined
    }
    const body = Buffer.from(await response.arrayBuffer())
    if (body.length === 0 || body.length > MAX_ICON_BYTES) {
      return undefined
    }
    const image = nativeImage.createFromBuffer(body)
    return image.isEmpty() ? undefined : image
  } catch {
    return undefined
  } finally {
    clearTimeout(timer)
  }
}
