import { z } from 'zod'

import { themeInstallUrl } from '@/shared/common/theme-links'
import type { ThemeLinkErrorKind } from '@/shared/common/types'

// The file the gallery serves at /themes/<id>/install.json. This is a contract with pola-web: do not change version 1.
export const INSTALL_FILE_MAX_BYTES = 512 * 1024
export const INSTALL_FILE_TIMEOUT_MS = 10_000

const installFileSchema = z.object({
  version: z.literal(1),
  id: z.string(),
  name: z.string(),
  author: z.string(),
  source: z.enum(['builtin', 'community']),
  theme: z.record(z.string(), z.unknown()).optional()
})

export type InstallFile = z.infer<typeof installFileSchema>

export type InstallFileResult = { ok: true; file: InstallFile } | { ok: false; kind: ThemeLinkErrorKind }

type FetchLike = (url: string, init: { redirect: 'error'; signal: AbortSignal }) => Promise<Response>

async function readLimited(response: Response, limit: number): Promise<string | null> {
  const declared = Number(response.headers.get('content-length'))
  if (Number.isFinite(declared) && declared > limit) {
    return null
  }
  const reader = response.body?.getReader()
  if (!reader) {
    return null
  }
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) {
      break
    }
    total += value.byteLength
    if (total > limit) {
      await reader.cancel()
      return null
    }
    chunks.push(value)
  }
  return Buffer.concat(chunks).toString('utf8')
}

// Never follows a redirect, gives up after ten seconds and reads at most 512 KiB.
export async function fetchInstallFile(
  id: string,
  origin: string,
  fetchImpl: FetchLike = (url, init) => fetch(url, init),
  timeoutMs: number = INSTALL_FILE_TIMEOUT_MS
): Promise<InstallFileResult> {
  let text: string | null
  try {
    const response = await fetchImpl(themeInstallUrl(id, origin), { redirect: 'error', signal: AbortSignal.timeout(timeoutMs) })
    if (response.status === 404) {
      return { ok: false, kind: 'not-found' }
    }
    if (!response.ok) {
      return { ok: false, kind: 'offline' }
    }
    text = await readLimited(response, INSTALL_FILE_MAX_BYTES)
  } catch {
    return { ok: false, kind: 'offline' }
  }
  if (text === null) {
    return { ok: false, kind: 'offline' }
  }
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    return { ok: false, kind: 'offline' }
  }
  const parsed = installFileSchema.safeParse(json)
  if (!parsed.success) {
    return { ok: false, kind: 'unsupported' }
  }
  if (parsed.data.id !== id) {
    return { ok: false, kind: 'offline' }
  }
  return { ok: true, file: parsed.data }
}
