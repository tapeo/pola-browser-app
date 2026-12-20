import type { FetchLike } from './google-auth'

const DRIVE_API = 'https://www.googleapis.com/drive/v3'
const DRIVE_UPLOAD = 'https://www.googleapis.com/upload/drive/v3'
const FOLDER_MIME = 'application/vnd.google-apps.folder'
const FILE_FIELDS = 'id,name,mimeType,size,modifiedTime,createdTime,parents'
const FOLDER_FIELDS = 'id,name,mimeType,createdTime,modifiedTime'
const META_TIMEOUT_MS = 15000
const TRANSFER_TIMEOUT_MS = 60000

export class DriveError extends Error {
  status: number
  constructor(message: string, status = 0) {
    super(message)
    this.name = 'DriveError'
    this.status = status
  }
}

export interface DriveFileInfo {
  id: string
  name: string
  mimeType: string
  modifiedAt: number
  createdTime: string
}

function escapeQuery(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")
}

interface RawDriveFile {
  id?: string
  name?: string
  mimeType?: string
  modifiedTime?: string
  createdTime?: string
}

function parseFile(raw: RawDriveFile): DriveFileInfo {
  const modified = raw.modifiedTime ? Date.parse(raw.modifiedTime) : Number.NaN
  return {
    id: raw.id ?? '',
    name: raw.name ?? '',
    mimeType: raw.mimeType ?? '',
    modifiedAt: Number.isFinite(modified) ? modified : Date.now(),
    createdTime: raw.createdTime ?? ''
  }
}

export interface DriveClientDeps {
  fetchImpl: FetchLike
  getAccessToken(forceRefresh: boolean): Promise<string | null>
}

export class DriveClient {
  private deps: DriveClientDeps

  constructor(deps: DriveClientDeps) {
    this.deps = deps
  }

  private async request(url: string, init: RequestInit, timeoutMs: number, retry = false): Promise<Response> {
    const token = await this.deps.getAccessToken(retry)
    if (!token) {
      throw new DriveError('Not signed in to Google Drive', 401)
    }
    const headers = { ...(init.headers as Record<string, string> | undefined), Authorization: `Bearer ${token}` }
    const response = await this.deps.fetchImpl(url, {
      ...init,
      headers,
      signal: AbortSignal.timeout(timeoutMs)
    })
    if (response.status === 401 && !retry) {
      return this.request(url, init, timeoutMs, true)
    }
    return response
  }

  private async readJson(response: Response): Promise<Record<string, unknown>> {
    if (!response.ok) {
      throw new DriveError(`Google Drive request failed (${response.status})`, response.status)
    }
    return (await response.json()) as Record<string, unknown>
  }

  async findFolder(name: string): Promise<DriveFileInfo | null> {
    const query = `name='${escapeQuery(name)}' and mimeType='${FOLDER_MIME}' and trashed=false`
    const url =
      `${DRIVE_API}/files?q=${encodeURIComponent(query)}` +
      `&fields=${encodeURIComponent(`files(${FOLDER_FIELDS})`)}&orderBy=createdTime`
    const response = await this.request(url, { method: 'GET', headers: { Accept: 'application/json' } }, META_TIMEOUT_MS)
    const data = await this.readJson(response)
    const files = (data.files as RawDriveFile[] | undefined) ?? []
    if (files.length === 0) {
      return null
    }
    if (files.length > 1) {
      console.warn(`[pola] multiple "${name}" folders in Drive, using the oldest`)
    }
    return parseFile(files[0])
  }

  async createFolder(name: string, parentId?: string): Promise<DriveFileInfo> {
    const metadata: Record<string, unknown> = { name, mimeType: FOLDER_MIME }
    if (parentId) {
      metadata.parents = [parentId]
    }
    const url = `${DRIVE_API}/files?fields=${encodeURIComponent(FOLDER_FIELDS)}`
    const response = await this.request(
      url,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(metadata) },
      META_TIMEOUT_MS
    )
    return parseFile((await this.readJson(response)) as RawDriveFile)
  }

  async findFile(name: string, folderId: string): Promise<DriveFileInfo | null> {
    const query = `name='${escapeQuery(name)}' and trashed=false and parents='${escapeQuery(folderId)}'`
    const url =
      `${DRIVE_API}/files?q=${encodeURIComponent(query)}` + `&fields=${encodeURIComponent(`files(${FILE_FIELDS})`)}`
    const response = await this.request(url, { method: 'GET', headers: { Accept: 'application/json' } }, META_TIMEOUT_MS)
    const data = await this.readJson(response)
    const files = (data.files as RawDriveFile[] | undefined) ?? []
    if (files.length === 0) {
      return null
    }
    return parseFile(files[0])
  }

  async uploadFile(options: {
    name: string
    folderId: string
    bytes: Buffer
    mimeType: string
  }): Promise<DriveFileInfo> {
    const boundary = '-------pola-sync-boundary'
    const metadata = JSON.stringify({ name: options.name, parents: [options.folderId] })
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Type: application/json\r\n\r\n${metadata}\r\n`),
      Buffer.from(`--${boundary}\r\nContent-Type: ${options.mimeType}\r\n\r\n`),
      options.bytes,
      Buffer.from(`\r\n--${boundary}--\r\n`)
    ])
    const url =
      `${DRIVE_UPLOAD}/files?uploadType=multipart` + `&fields=${encodeURIComponent(FILE_FIELDS)}`
    const response = await this.request(
      url,
      {
        method: 'POST',
        headers: {
          'Content-Type': `multipart/related; boundary=${boundary}`,
          'Content-Length': String(body.length)
        },
        body: new Uint8Array(body)
      },
      TRANSFER_TIMEOUT_MS
    )
    return parseFile((await this.readJson(response)) as RawDriveFile)
  }

  async updateFile(options: { fileId: string; bytes: Buffer; mimeType: string }): Promise<DriveFileInfo> {
    const url =
      `${DRIVE_UPLOAD}/files/${encodeURIComponent(options.fileId)}?uploadType=media` +
      `&fields=${encodeURIComponent(FILE_FIELDS)}`
    const response = await this.request(
      url,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': options.mimeType,
          'Content-Length': String(options.bytes.length)
        },
        body: new Uint8Array(options.bytes)
      },
      TRANSFER_TIMEOUT_MS
    )
    return parseFile((await this.readJson(response)) as RawDriveFile)
  }

  async downloadFile(fileId: string): Promise<Buffer> {
    const url = `${DRIVE_API}/files/${encodeURIComponent(fileId)}?alt=media`
    const response = await this.request(url, { method: 'GET' }, TRANSFER_TIMEOUT_MS)
    if (!response.ok) {
      throw new DriveError(`Google Drive download failed (${response.status})`, response.status)
    }
    return Buffer.from(await response.arrayBuffer())
  }
}
