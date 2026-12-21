import fs from 'node:fs'
import path from 'node:path'

import { mainOutPath } from '@/shared/main/app-paths'

import { DRM_SCHEME, DRM_WARNING_HOST } from '../shared/contract'

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8'
}

function notFound(): Response {
  return new Response('Not found', { status: 404 })
}

export function contentTypeFor(filePath: string): string {
  const extension = path.extname(filePath).toLowerCase()
  const found = CONTENT_TYPES[extension]
  if (found) {
    return found
  }
  return 'application/octet-stream'
}

export function resolveDrmFile(
  rendererRoot: string,
  pathname: string,
  exists: (candidate: string) => boolean = fs.existsSync
): string | null {
  let decoded: string
  try {
    decoded = decodeURIComponent(pathname)
  } catch {
    return null
  }
  if (decoded.includes('\\') || decoded.includes('\0')) {
    return null
  }
  let segments: string[]
  if (decoded === '' || decoded === '/' || decoded === '/index.html') {
    segments = ['drm', 'index.html']
  } else {
    segments = decoded.split('/').filter((part) => part.length > 0)
    if (segments.some((part) => part === '.' || part === '..')) {
      return null
    }
  }
  if (segments.length === 0) {
    return null
  }
  const candidates: string[][] = [segments]
  const first = segments[0]
  if (first !== 'drm') {
    candidates.push(['drm', ...segments])
  }
  const root = path.resolve(rendererRoot)
  for (const candidateSegments of candidates) {
    const candidate = path.resolve(root, ...candidateSegments)
    if (candidate !== root && !candidate.startsWith(`${root}${path.sep}`)) {
      continue
    }
    if (exists(candidate)) {
      return candidate
    }
  }
  return null
}

function devTargets(pathname: string): string[] {
  if (pathname === '' || pathname === '/' || pathname === '/index.html') {
    return ['/drm/index.html']
  }
  if (pathname.startsWith('/drm/')) {
    return [pathname]
  }
  return [pathname, `/drm${pathname}`]
}

async function proxyDevRenderer(devUrl: string, parsed: URL): Promise<Response> {
  const base = devUrl.replace(/\/+$/, '')
  const targets = devTargets(parsed.pathname)
  for (const target of targets) {
    try {
      const response = await fetch(`${base}${target}${parsed.search}`)
      if (response.status === 404) {
        await response.body?.cancel()
        continue
      }
      const headers = new Headers()
      const contentType = response.headers.get('content-type')
      if (contentType) {
        headers.set('content-type', contentType)
      }
      const body = await response.arrayBuffer()
      return new Response(body, { status: response.status, headers })
    } catch {
      continue
    }
  }
  return notFound()
}

export async function handleDrmProtocolRequest(requestUrl: string): Promise<Response> {
  let parsed: URL
  try {
    parsed = new URL(requestUrl)
  } catch {
    return notFound()
  }
  if (parsed.protocol !== `${DRM_SCHEME}:` || parsed.hostname !== DRM_WARNING_HOST) {
    return notFound()
  }
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  if (devUrl) {
    return await proxyDevRenderer(devUrl, parsed)
  }
  const filePath = resolveDrmFile(mainOutPath('renderer'), parsed.pathname)
  if (!filePath) {
    return notFound()
  }
  try {
    const data = await fs.promises.readFile(filePath)
    return new Response(new Uint8Array(data), {
      status: 200,
      headers: {
        'content-type': contentTypeFor(filePath),
        'cache-control': 'no-store'
      }
    })
  } catch {
    return notFound()
  }
}
