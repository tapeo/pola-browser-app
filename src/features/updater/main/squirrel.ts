import fs from 'node:fs'
import http from 'node:http'
import { randomBytes } from 'node:crypto'
import type { AddressInfo } from 'node:net'
import { autoUpdater } from 'electron'
import type { UpdaterReleaseView } from '@/shared/common/types'
import { INSTALL_TIMEOUT_MS } from '../shared/constants'
import { UpdaterError } from './errors'

export interface UpdateInstaller {
  install(zipPath: string, release: UpdaterReleaseView): Promise<void>
  quitAndInstall(): void
}

export interface LocalUpdateServer {
  port: number
  nonce: string
  baseUrl: string
  close(): Promise<void>
}

export async function startLocalUpdateServer(zipPath: string): Promise<LocalUpdateServer> {
  const nonce = randomBytes(32).toString('hex')
  const feedRoute = `/${nonce}/feed.json`
  const zipRoute = `/${nonce}/update.zip`
  let port = 0
  const server = http.createServer((request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(404)
      response.end()
      return
    }
    const requestUrl = new URL(request.url ?? '/', 'http://127.0.0.1')
    if (requestUrl.pathname === feedRoute) {
      response.writeHead(200, {
        'Content-Type': 'application/json',
        'Cache-Control': 'no-store'
      })
      response.end(JSON.stringify({ url: `http://127.0.0.1:${port}${zipRoute}` }))
      return
    }
    if (requestUrl.pathname === zipRoute) {
      let stat: fs.Stats
      try {
        stat = fs.statSync(zipPath)
      } catch {
        response.writeHead(404)
        response.end()
        return
      }
      response.writeHead(200, {
        'Content-Type': 'application/zip',
        'Content-Length': String(stat.size),
        'Cache-Control': 'no-store'
      })
      if (request.method === 'HEAD') {
        response.end()
        return
      }
      const stream = fs.createReadStream(zipPath)
      stream.on('error', () => {
        response.destroy()
      })
      request.on('close', () => {
        stream.destroy()
      })
      stream.pipe(response)
      return
    }
    response.writeHead(404)
    response.end()
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve())
  })
  const address = server.address() as AddressInfo
  port = address.port
  return {
    port,
    nonce,
    baseUrl: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise<void>((resolve) => {
        try {
          server.close(() => resolve())
        } catch {
          resolve()
        }
      })
  }
}

export function createSquirrelInstaller(): UpdateInstaller {
  let server: LocalUpdateServer | null = null
  let timeout: ReturnType<typeof setTimeout> | null = null
  let onDownloaded: (() => void) | null = null
  let onError: ((error: Error) => void) | null = null

  const cleanup = async (): Promise<void> => {
    if (timeout) {
      clearTimeout(timeout)
      timeout = null
    }
    if (onDownloaded) {
      autoUpdater.removeListener('update-downloaded', onDownloaded)
      onDownloaded = null
    }
    if (onError) {
      autoUpdater.removeListener('error', onError)
      onError = null
    }
    if (server) {
      const current = server
      server = null
      await current.close()
    }
  }

  return {
    install: async (zipPath: string): Promise<void> => {
      await cleanup()
      server = await startLocalUpdateServer(zipPath)
      const activeServer = server
      return new Promise<void>((resolve, reject) => {
        const finish = (error?: UpdaterError): void => {
          void cleanup().then(() => {
            if (error) {
              reject(error)
            } else {
              resolve()
            }
          })
        }
        onDownloaded = () => finish()
        onError = (error: Error) => finish(new UpdaterError('install_failed', error.message))
        autoUpdater.once('update-downloaded', onDownloaded)
        autoUpdater.once('error', onError)
        timeout = setTimeout(() => {
          finish(new UpdaterError('install_timeout'))
        }, INSTALL_TIMEOUT_MS)
        try {
          autoUpdater.setFeedURL({
            url: `${activeServer.baseUrl}/${activeServer.nonce}/feed.json`,
            serverType: 'json'
          })
          autoUpdater.checkForUpdates()
        } catch (error) {
          finish(new UpdaterError('install_failed', error instanceof Error ? error.message : String(error)))
        }
      })
    },
    quitAndInstall: (): void => {
      autoUpdater.quitAndInstall()
    }
  }
}
