import http from 'node:http'
import type { AddressInfo } from 'node:net'

export interface CallbackResult {
  code: string | null
  state: string | null
  error: string | null
}

export interface CallbackServer {
  redirectUri: string
  waitForCallback(timeoutMs: number): Promise<CallbackResult>
  close(): void
}

export async function startCallbackServer(path = '/callback'): Promise<CallbackServer> {
  let resolveResult: ((result: CallbackResult) => void) | null = null
  let settled = false
  const resultPromise = new Promise<CallbackResult>((resolve) => {
    resolveResult = resolve
  })
  const finish = (result: CallbackResult): void => {
    if (settled) {
      return
    }
    settled = true
    resolveResult?.(result)
  }
  const server = http.createServer((request, response) => {
    const requestUrl = new URL(request.url ?? '/', 'http://127.0.0.1')
    if (requestUrl.pathname !== path) {
      response.writeHead(404)
      response.end()
      return
    }
    finish({
      code: requestUrl.searchParams.get('code'),
      state: requestUrl.searchParams.get('state'),
      error: requestUrl.searchParams.get('error')
    })
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    response.end(
      '<!doctype html><meta charset="utf-8"><title>Pola</title>' +
        '<p>Sign-in complete. You can close this window and return to Pola.</p>'
    )
  })
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve())
  })
  const address = server.address() as AddressInfo
  const redirectUri = `http://127.0.0.1:${address.port}${path}`
  return {
    redirectUri,
    waitForCallback: (timeoutMs: number) =>
      new Promise<CallbackResult>((resolve) => {
        const timer = setTimeout(() => {
          finish({ code: null, state: null, error: 'timeout' })
        }, timeoutMs)
        void resultPromise.then((result) => {
          clearTimeout(timer)
          resolve(result)
        })
      }),
    close: () => {
      try {
        server.close()
      } catch {
        // already closed
      }
    }
  }
}
