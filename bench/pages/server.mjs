import http from 'node:http'

import {
  blankHtml,
  computeHtml,
  heavyDomHtml,
  heavyJsBundle,
  heavyJsHtml,
  iconAsset,
  memoryHtml,
  minimalHtml,
  moduleAsset,
  multiResourceHtml,
  readyHtml,
  styleAsset
} from './fixtures.mjs'

export async function startBenchServer() {
  const beacons = new Map()
  const waiters = new Map()
  const requests = []

  function recordBeacon(token) {
    const timestamp = performance.now()
    const waiter = waiters.get(token)
    if (waiter) {
      waiters.delete(token)
      waiter.resolve(timestamp)
      return
    }
    beacons.set(token, timestamp)
  }

  function waitBeacon(token, timeoutMs = 20000) {
    if (beacons.has(token)) {
      const timestamp = beacons.get(token)
      beacons.delete(token)
      return Promise.resolve(timestamp)
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        waiters.delete(token)
        reject(new Error(`Beacon timeout: ${token}`))
      }, timeoutMs)
      waiters.set(token, {
        resolve: (timestamp) => {
          clearTimeout(timer)
          resolve(timestamp)
        }
      })
    })
  }

  const server = http.createServer((request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1')
    requests.push(url.pathname + url.search)
    if (url.pathname === '/beacon') {
      recordBeacon(url.searchParams.get('token'))
      response.writeHead(204)
      response.end()
      return
    }
    const cacheControl = url.searchParams.get('cache') === '1' ? 'public, max-age=3600' : 'no-store'
    if (url.pathname === '/blank') {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
      response.end(blankHtml())
      return
    }
    if (url.pathname === '/ready.html') {
      const id = url.searchParams.get('id') || '0'
      const delay = Number(url.searchParams.get('delay') || 0)
      const respond = () => {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
        response.end(readyHtml(id))
      }
      if (Number.isFinite(delay) && delay > 0) {
        setTimeout(respond, Math.min(delay, 5000))
      } else {
        respond()
      }
      return
    }
    if (url.pathname === '/l1') {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': cacheControl })
      response.end(minimalHtml())
      return
    }
    if (url.pathname === '/l2') {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': cacheControl })
      response.end(heavyDomHtml())
      return
    }
    if (url.pathname === '/l3') {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': cacheControl })
      response.end(heavyJsHtml())
      return
    }
    if (url.pathname === '/l4') {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': cacheControl })
      response.end(multiResourceHtml())
      return
    }
    if (url.pathname === '/compute') {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
      response.end(computeHtml())
      return
    }
    const memoryMatch = url.pathname.match(/^\/memory\/(\d+)$/)
    if (memoryMatch) {
      response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
      response.end(memoryHtml(Number(memoryMatch[1])))
      return
    }
    if (url.pathname === '/assets/spa.js') {
      response.writeHead(200, { 'Content-Type': 'application/javascript', 'Cache-Control': cacheControl })
      response.end(heavyJsBundle())
      return
    }
    if (url.pathname.startsWith('/assets/style_')) {
      const index = url.pathname.match(/(\d+)/)?.[1] || '0'
      response.writeHead(200, { 'Content-Type': 'text/css', 'Cache-Control': cacheControl })
      response.end(styleAsset(index))
      return
    }
    if (url.pathname.startsWith('/assets/mod_')) {
      const index = url.pathname.match(/(\d+)/)?.[1] || '0'
      response.writeHead(200, { 'Content-Type': 'application/javascript', 'Cache-Control': cacheControl })
      response.end(moduleAsset(index))
      return
    }
    if (url.pathname.startsWith('/assets/icon_')) {
      const index = url.pathname.match(/(\d+)/)?.[1] || '0'
      response.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': cacheControl })
      response.end(iconAsset(index))
      return
    }
    response.writeHead(204)
    response.end()
  })

  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', resolve)
  })
  const address = server.address()
  return {
    server,
    port: address.port,
    baseUrl: `http://127.0.0.1:${address.port}`,
    requests,
    waitBeacon,
    async close() {
      for (const waiter of waiters.values()) {
        waiter.resolve = () => undefined
      }
      await new Promise((resolve) => {
        server.close(resolve)
      })
    }
  }
}
