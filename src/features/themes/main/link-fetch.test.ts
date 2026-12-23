import { describe, expect, it } from 'vitest'

import { INSTALL_FILE_MAX_BYTES, fetchInstallFile } from './link-fetch'

const GOOD = { version: 1, id: 'fjord', name: 'Fjord', author: 'Pola', source: 'community', theme: { version: 1, name: 'Fjord' } }

function respond(body: string, init?: ResponseInit): () => Promise<Response> {
  return () => Promise.resolve(new Response(body, init))
}

describe('fetchInstallFile', () => {
  it('reads a valid install file and asks for the right address without following redirects', async () => {
    let seen: { url: string; redirect: string } | null = null
    const result = await fetchInstallFile('fjord', 'https://example.test', (url, init) => {
      seen = { url, redirect: init.redirect }
      return Promise.resolve(new Response(JSON.stringify(GOOD)))
    })
    expect(result).toEqual({ ok: true, file: GOOD })
    expect(seen).toEqual({ url: 'https://example.test/themes/fjord/install.json', redirect: 'error' })
  })

  it('accepts a built-in entry without a theme', async () => {
    const entry = { version: 1, id: 'haze', name: 'Haze', author: 'Pola', source: 'builtin' }
    const result = await fetchInstallFile('haze', 'https://example.test', respond(JSON.stringify(entry)))
    expect(result).toEqual({ ok: true, file: entry })
  })

  it('maps a 404 to not-found', async () => {
    const result = await fetchInstallFile('nope', 'https://example.test', respond('', { status: 404 }))
    expect(result).toEqual({ ok: false, kind: 'not-found' })
  })

  it('maps network failures, redirects, server errors and bad bodies to offline', async () => {
    const failing = (): Promise<Response> => Promise.reject(new TypeError('fetch failed'))
    expect(await fetchInstallFile('fjord', 'https://example.test', failing)).toEqual({ ok: false, kind: 'offline' })
    expect(await fetchInstallFile('fjord', 'https://example.test', respond('', { status: 503 }))).toEqual({ ok: false, kind: 'offline' })
    expect(await fetchInstallFile('fjord', 'https://example.test', respond('<html>'))).toEqual({ ok: false, kind: 'offline' })
  })

  it('rejects a file whose id is not the one requested', async () => {
    const other = JSON.stringify({ ...GOOD, id: 'plum' })
    expect(await fetchInstallFile('fjord', 'https://example.test', respond(other))).toEqual({ ok: false, kind: 'offline' })
  })

  it('rejects a file larger than the limit, declared or streamed', async () => {
    const big = 'x'.repeat(INSTALL_FILE_MAX_BYTES + 1)
    expect(await fetchInstallFile('fjord', 'https://example.test', respond(big))).toEqual({ ok: false, kind: 'offline' })
    const declared = respond('{}', { headers: { 'content-length': String(INSTALL_FILE_MAX_BYTES + 1) } })
    expect(await fetchInstallFile('fjord', 'https://example.test', declared)).toEqual({ ok: false, kind: 'offline' })
  })

  it('maps another file version or shape to unsupported', async () => {
    const future = JSON.stringify({ ...GOOD, version: 2 })
    expect(await fetchInstallFile('fjord', 'https://example.test', respond(future))).toEqual({ ok: false, kind: 'unsupported' })
    expect(await fetchInstallFile('fjord', 'https://example.test', respond('{"version":1}'))).toEqual({ ok: false, kind: 'unsupported' })
  })
})
