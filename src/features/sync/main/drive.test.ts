import { describe, expect, it, vi } from 'vitest'
import { DriveClient, DriveError } from './drive'

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
}

describe('DriveClient', () => {
  it('finds the oldest Pola folder and escapes the query', async () => {
    const calls: string[] = []
    const fetchImpl = vi.fn(async (url: string) => {
      calls.push(url)
      return jsonResponse({
        files: [
          { id: 'f-old', name: "Pola'", mimeType: 'application/vnd.google-apps.folder', createdTime: '2024-01-01T00:00:00Z', modifiedTime: '2024-01-01T00:00:00Z' },
          { id: 'f-new', name: "Pola'", mimeType: 'application/vnd.google-apps.folder', createdTime: '2025-01-01T00:00:00Z', modifiedTime: '2025-01-01T00:00:00Z' }
        ]
      })
    })
    const client = new DriveClient({
      fetchImpl: fetchImpl as unknown as typeof fetch,
      getAccessToken: async () => 'token'
    })
    const folder = await client.findFolder("Pola'")
    expect(folder?.id).toBe('f-old')
    expect(decodeURIComponent(calls[0])).toContain("name='Pola\\''")
    expect(calls[0]).toContain('trashed%3Dfalse')
  })

  it('creates the folder, uploads multipart, updates, lists and downloads', async () => {
    const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
      if (url.includes('/upload/drive/v3/files/file-1?uploadType=media') && init?.method === 'PATCH') {
        return jsonResponse({ id: 'file-1', name: 'pola-sync.json.gz', mimeType: 'application/gzip', modifiedTime: '2026-12-17T11:00:00.000Z' })
      }
      if (url.includes('/upload/drive/v3/files?')) {
        return jsonResponse({ id: 'file-1', name: 'pola-sync.json.gz', mimeType: 'application/gzip', modifiedTime: '2026-12-17T10:00:00.000Z' })
      }
      if (url.includes('alt=media')) {
        return new Response(new Uint8Array([1, 2, 3]), { status: 200 })
      }
      if (init?.method === 'POST') {
        return jsonResponse({ id: 'folder-1', name: 'Pola', mimeType: 'application/vnd.google-apps.folder', createdTime: '2026-12-17T10:00:00.000Z', modifiedTime: '2026-12-17T10:00:00.000Z' })
      }
      if (decodeURIComponent(url).includes("mimeType='application/vnd.google-apps.folder'")) {
        return jsonResponse({ files: [] })
      }
      if (url.includes('files?')) {
        return jsonResponse({ files: [{ id: 'file-1', name: 'pola-sync.json.gz', mimeType: 'application/gzip', modifiedTime: '2026-12-17T10:00:00.000Z' }] })
      }
      return jsonResponse({})
    })
    const getAccessToken = vi.fn(async () => 'token')
    const client = new DriveClient({ fetchImpl: fetchImpl as unknown as typeof fetch, getAccessToken })

    const created = await client.createFolder('Pola')
    expect(created.id).toBe('folder-1')

    const uploaded = await client.uploadFile({
      name: 'pola-sync.json.gz',
      folderId: 'folder-1',
      bytes: Buffer.from('hello'),
      mimeType: 'application/gzip'
    })
    expect(uploaded.id).toBe('file-1')
    expect(uploaded.modifiedAt).toBe(Date.parse('2026-12-17T10:00:00.000Z'))
    const uploadCall = fetchImpl.mock.calls.find((call) => String(call[0]).includes('/upload/drive/v3/files?'))
    const uploadInit = uploadCall?.[1] as RequestInit
    expect(String(uploadInit.headers && (uploadInit.headers as Record<string, string>)['Content-Type'])).toContain('multipart/related')
    const uploadBody = Buffer.from(uploadInit.body as Uint8Array).toString('latin1')
    expect(uploadBody).toContain('"name":"pola-sync.json.gz"')
    expect(uploadBody).toContain('hello')

    const updated = await client.updateFile({ fileId: 'file-1', bytes: Buffer.from('hi'), mimeType: 'application/gzip' })
    expect(updated.modifiedAt).toBe(Date.parse('2026-12-17T11:00:00.000Z'))

    const found = await client.findFile('pola-sync.json.gz', 'folder-1')
    expect(found?.id).toBe('file-1')

    const downloaded = await client.downloadFile('file-1')
    expect([...downloaded]).toEqual([1, 2, 3])
  })

  it('refreshes once on 401 and retries', async () => {
    const getAccessToken = vi.fn(async (force: boolean) => (force ? 'fresh' : 'stale'))
    const fetchImpl = vi.fn(async (_url: string, init?: RequestInit) => {
      const headers = init?.headers as Record<string, string> | undefined
      if (headers?.Authorization === 'Bearer stale') {
        return jsonResponse({ error: 'expired' }, 401)
      }
      return jsonResponse({ files: [] })
    })
    const client = new DriveClient({ fetchImpl: fetchImpl as unknown as typeof fetch, getAccessToken })
    const found = await client.findFolder('Pola')
    expect(found).toBeNull()
    expect(getAccessToken.mock.calls.map(([force]) => force)).toEqual([false, true])
  })

  it('maps errors and missing tokens', async () => {
    const client = new DriveClient({
      fetchImpl: vi.fn(async () => jsonResponse({}, 500)) as unknown as typeof fetch,
      getAccessToken: async () => 'token'
    })
    await expect(client.findFolder('Pola')).rejects.toBeInstanceOf(DriveError)
    const noToken = new DriveClient({
      fetchImpl: vi.fn() as unknown as typeof fetch,
      getAccessToken: async () => null
    })
    await expect(noToken.findFolder('Pola')).rejects.toMatchObject({ status: 401 })
  })
})
