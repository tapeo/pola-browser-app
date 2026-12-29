import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import type { AddressInfo } from 'node:net'
import { serveLoginPage } from './login-pages'
import { serveReaderPage } from './reader-pages'

function buildIco(red: number, green: number, blue: number): Buffer {
  const size = 16
  const maskStride = Math.ceil(size / 32) * 4
  const dib = Buffer.alloc(40 + size * size * 4 + maskStride * size)
  dib.writeUInt32LE(40, 0)
  dib.writeInt32LE(size, 4)
  dib.writeInt32LE(size * 2, 8)
  dib.writeUInt16LE(1, 12)
  dib.writeUInt16LE(32, 14)
  dib.writeUInt32LE(size * size * 4, 20)
  for (let index = 0; index < size * size; index += 1) {
    const offset = 40 + index * 4
    dib[offset] = blue
    dib[offset + 1] = green
    dib[offset + 2] = red
    dib[offset + 3] = 255
  }
  const header = Buffer.alloc(22)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(1, 4)
  header.writeUInt8(size, 6)
  header.writeUInt8(size, 7)
  header.writeUInt16LE(1, 10)
  header.writeUInt16LE(32, 12)
  header.writeUInt32LE(dib.length, 14)
  header.writeUInt32LE(22, 18)
  return Buffer.concat([header, dib])
}

const FAVICON_A = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR4nGO4o6FBEmIY1TCqYfhqAAAyBCwQhvh37QAAAABJRU5ErkJggg==', 'base64')
const FAVICON_B = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR4nGPQCLhDEmIY1TCqYfhqAAANiFQQvOkcpQAAAABJRU5ErkJggg==', 'base64')
const FAVICON_ICO = buildIco(220, 120, 40)

export interface TestServer {
  url: string
  close(): Promise<void>
  requests: string[]
}

export async function startServer(): Promise<TestServer> {
  const requests: string[] = []
  const pendingSlow = new Set<() => void>()
  let serveRootFavicon = true
  const server = http.createServer((req, res) => {
    const parsed = new URL(req.url ?? '/', 'http://127.0.0.1')
    requests.push(parsed.pathname + parsed.search)
    if (serveReaderPage(parsed.pathname, res)) {
      return
    }
    if (serveLoginPage(parsed.pathname, res)) {
      return
    }
    if (parsed.pathname === '/redirect') {
      res.writeHead(302, { location: parsed.searchParams.get('to') ?? '/page1' })
      res.end()
      return
    }
    if (parsed.pathname === '/pingpong') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(`<!doctype html><html><head><title>Ping pong</title></head><body><script>
        const query = new URLSearchParams(location.search)
        const left = Number(query.get('left'))
        const other = query.get('other')
        if (left > 0) {
          const next = new URLSearchParams({ other: location.origin, left: String(left - 1) })
          setTimeout(function () { location.href = other + '/pingpong?' + next }, 100)
        }
      </script></body></html>`)
      return
    }
    if (parsed.pathname === '/blank-popup') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(`<!doctype html><html><head><title>Blank popup opener</title></head><body>
        <button id="open-blank">Open blank</button>
        <script>
          document.getElementById('open-blank').addEventListener('click', function () {
            const popup = window.open('about:blank')
            if (!popup) return
            popup.document.open()
            popup.document.write('<!doctype html><html><head><title>Blank popup filled</title></head><body><h1>Filled blank</h1></body></html>')
            popup.document.close()
          })
        </script>
      </body></html>`)
      return
    }
    if (parsed.pathname === '/page1') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(`<!doctype html><html><head><title>Page one</title></head><body>
        <h1 id="title">Page one</h1>
        <a id="next" href="/page2">Go to page 2</a>
        <a id="download" href="/file.bin" download>Download</a>
        <a id="slow" href="/slow.bin" download>Slow download</a>
        <a id="fail" href="/fail.bin" download>Failing download</a>
        <a id="popup" href="/popup" target="_blank">Open popup</a>
        <button id="openwindow" onclick="window.open('/page2','','width=400,height=300')">Window</button>
        <button id="blank" onclick="window.open('/page2')">No size</button>
        <script>
          window.cookieValue = document.cookie;
          if (location.search.includes('setcookie=')) {
            document.cookie = 'profile=' + new URLSearchParams(location.search).get('setcookie') + '; path=/; max-age=3600';
            window.cookieValue = document.cookie;
          }
          document.getElementById('next').addEventListener('click', function (e) {
            e.preventDefault();
            history.pushState({}, '', '/page2');
            document.getElementById('title').textContent = 'Page two SPA';
            document.title = 'Page two SPA';
          });
        </script>
      </body></html>`)
      return
    }
    if (parsed.pathname === '/page2') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(`<!doctype html><html><head><title>Page two</title></head><body><h1>Page two</h1><a id="back" href="/page1">Back</a></body></html>`)
      return
    }
    if (parsed.pathname === '/login') {
      const failing = parsed.searchParams.get('fail') === '1'
      let action = '/welcome'
      let method = 'post'
      if (failing) {
        action = '/login'
        method = 'get'
      }
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(`<!doctype html><html><head><title>Login</title></head><body>
        <form id="login-form" action="${action}" method="${method}">
          <input id="username" name="username" autocomplete="username">
          <input id="password" name="password" type="password" autocomplete="current-password">
          <button id="submit" type="submit">Sign in</button>
        </form>
      </body></html>`)
      return
    }
    if (parsed.pathname === '/welcome') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end('<!doctype html><html><head><title>Welcome</title></head><body><h1 id="welcome">Welcome</h1></body></html>')
      return
    }
    if (parsed.pathname === '/signup') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(`<!doctype html><html><head><title>Sign up</title></head><body>
        <form id="signup-form" action="/welcome" method="post">
          <input id="signup-username" name="username" autocomplete="username">
          <input id="newpassword" name="newpassword" type="password" autocomplete="new-password">
          <input id="confirm" name="confirm" type="password" autocomplete="new-password">
          <button id="signup-submit" type="submit">Create account</button>
        </form>
      </body></html>`)
      return
    }
    if (parsed.pathname === '/open-popup-login') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(`<!doctype html><html><head><title>Open popup login</title></head><body>
        <button id="open-login-popup" type="button" onclick="window.open('/popup-login-page', '', 'width=520,height=640')">Open login window</button>
      </body></html>`)
      return
    }
    if (parsed.pathname === '/popup-login-page') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(`<!doctype html><html><head><title>Popup login</title></head><body>
        <form id="login-form" action="/welcome" method="post">
          <input id="username" name="username" autocomplete="username">
          <input id="password" name="password" type="password" autocomplete="current-password">
          <button id="submit" type="submit">Sign in</button>
        </form>
      </body></html>`)
      return
    }
    if (parsed.pathname === '/two-step') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(`<!doctype html><html><head><title>Two step</title></head><body>
        <form id="step-one" action="/two-step-password" method="get">
          <input id="step-username" name="username" autocomplete="username">
          <button id="step-submit" type="submit">Next</button>
        </form>
      </body></html>`)
      return
    }
    if (parsed.pathname === '/two-step-password') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(`<!doctype html><html><head><title>Two step password</title></head><body>
        <form id="step-two" action="/welcome" method="post">
          <input id="step-password" name="password" type="password" autocomplete="current-password">
          <button id="step-two-submit" type="submit">Sign in</button>
        </form>
      </body></html>`)
      return
    }
    if (parsed.pathname === '/popup') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(`<!doctype html><html><head><title>Popup</title></head><body><h1>Popup</h1><div id="opener">${parsed.searchParams.get('x') ?? ''}</div><script>document.getElementById('opener').textContent = window.opener ? 'has-opener' : 'no-opener';</script></body></html>`)
      return
    }
    if (parsed.pathname === '/file.bin') {
      const size = 400000
      res.writeHead(200, {
        'content-type': 'application/octet-stream',
        'content-disposition': 'attachment; filename="test-download.bin"',
        'content-length': String(size)
      })
      res.end(Buffer.alloc(size, 7))
      return
    }
    if (parsed.pathname === '/slow.bin') {
      const size = 800000
      const chunks = 16
      res.writeHead(200, {
        'content-type': 'application/octet-stream',
        'content-disposition': 'attachment; filename="slow-download.bin"',
        'content-length': String(size)
      })
      const chunk = Buffer.alloc(size / chunks, 7)
      let sent = 0
      const timer = setInterval(() => {
        if (res.destroyed) {
          stop()
          return
        }
        if (sent >= chunks) {
          res.end()
          stop()
          return
        }
        res.write(chunk)
        sent += 1
      }, 120)
      const stop = () => {
        clearInterval(timer)
        pendingSlow.delete(stop)
        if (!res.writableEnded && !res.destroyed) {
          res.destroy()
        }
      }
      pendingSlow.add(stop)
      res.on('close', () => {
        clearInterval(timer)
        pendingSlow.delete(stop)
      })
      return
    }
    if (parsed.pathname === '/fail.bin') {
      const size = 800000
      res.writeHead(200, {
        'content-type': 'application/octet-stream',
        'content-disposition': 'attachment; filename="fail-download.bin"',
        'content-length': String(size),
        connection: 'close'
      })
      res.write(Buffer.alloc(50000, 7))
      const timer = setTimeout(() => {
        pendingSlow.delete(stop)
        res.socket?.resetAndDestroy()
      }, 1500)
      const stop = () => {
        clearTimeout(timer)
        pendingSlow.delete(stop)
        if (!res.writableEnded && !res.destroyed) {
          res.destroy()
        }
      }
      pendingSlow.add(stop)
      res.on('close', () => {
        clearTimeout(timer)
        pendingSlow.delete(stop)
      })
      return
    }
    if (parsed.pathname === '/media') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(`<!doctype html><html><head><title>Media Test</title></head><body>
        <audio id="audio" src="/tone.wav" loop></audio>
        <video id="video" width="320" height="240" src="/video.webm"></video>
        <script>
          window.handlers = {};
          if (navigator.mediaSession) {
            navigator.mediaSession.setActionHandler('play', function () { window.handlers.play = true; });
            navigator.mediaSession.setActionHandler('pause', function () { window.handlers.pause = true; });
            navigator.mediaSession.setActionHandler('previoustrack', function () { window.handlers.prev = true; });
            navigator.mediaSession.setActionHandler('nexttrack', function () { window.handlers.next = true; });
            try {
              navigator.mediaSession.metadata = new MediaMetadata({ title: 'Test track', artist: 'Test artist', artwork: [] });
            } catch (e) {}
          }
        </script>
      </body></html>`)
      return
    }
    if (parsed.pathname === '/call') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(`<!doctype html><html><head><title>Call Test</title></head><body>
        <script>
          window.ctx = new AudioContext();
          window.osc = window.ctx.createOscillator();
          window.gain = window.ctx.createGain();
          window.gain.gain.value = 0;
          window.osc.connect(window.gain);
          window.gain.connect(window.ctx.destination);
          window.osc.start();
          window.setSound = function (on) {
            if (window.ctx.state === 'suspended') { window.ctx.resume(); }
            window.gain.gain.value = on ? 0.2 : 0;
          };
        </script>
      </body></html>`)
      return
    }
    if (parsed.pathname === '/video.webm') {
      const file = path.join(__dirname, 'fixtures', 'video.webm')
      const data = fs.readFileSync(file)
      res.writeHead(200, { 'content-type': 'video/webm', 'content-length': String(data.length), 'accept-ranges': 'bytes' })
      res.end(data)
      return
    }
    if (parsed.pathname === '/tone.wav') {
      const sampleRate = 8000
      const seconds = 8
      const samples = sampleRate * seconds
      const dataSize = samples
      const buffer = Buffer.alloc(44 + dataSize)
      buffer.write('RIFF', 0)
      buffer.writeUInt32LE(36 + dataSize, 4)
      buffer.write('WAVE', 8)
      buffer.write('fmt ', 12)
      buffer.writeUInt32LE(16, 16)
      buffer.writeUInt16LE(1, 20)
      buffer.writeUInt16LE(1, 22)
      buffer.writeUInt32LE(sampleRate, 24)
      buffer.writeUInt32LE(sampleRate, 28)
      buffer.writeUInt16LE(1, 32)
      buffer.writeUInt16LE(8, 34)
      buffer.write('data', 36)
      buffer.writeUInt32LE(dataSize, 40)
      for (let index = 0; index < dataSize; index += 1) {
        buffer[44 + index] = 128 + Math.round(100 * Math.sin((index / sampleRate) * 2 * Math.PI * 440))
      }
      res.writeHead(200, { 'content-type': 'audio/wav', 'content-length': String(buffer.length) })
      res.end(buffer)
      return
    }
    if (parsed.pathname === '/favicon.ico') {
      if (!serveRootFavicon) {
        res.writeHead(404, { 'content-type': 'text/plain' })
        res.end('not found')
        return
      }
      res.writeHead(200, { 'content-type': 'image/x-icon', 'content-length': String(FAVICON_ICO.length) })
      res.end(FAVICON_ICO)
      return
    }
    if (parsed.pathname === '/favicon-only.svg') {
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" fill="red"/></svg>'
      res.writeHead(200, { 'content-type': 'image/svg+xml', 'content-length': String(svg.length) })
      res.end(svg)
      return
    }
    if (parsed.pathname === '/favicon-a.png' || parsed.pathname === '/favicon-b.png') {
      const isA = parsed.pathname === '/favicon-a.png'
      const icon = isA ? FAVICON_A : FAVICON_B
      res.writeHead(200, { 'content-type': 'image/png', 'content-length': String(icon.length) })
      res.end(icon)
      return
    }
    if (parsed.pathname === '/favicon-slow.png') {
      const icon = FAVICON_A
      setTimeout(() => {
        res.writeHead(200, { 'content-type': 'image/png', 'content-length': String(icon.length) })
        res.end(icon)
      }, 1500)
      return
    }
    if (parsed.pathname === '/favicon-a') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end('<!doctype html><html><head><title>Favicon A</title><link rel="icon" href="/favicon-a.png"></head><body><h1>Favicon A</h1></body></html>')
      return
    }
    if (parsed.pathname === '/favicon-slow') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end('<!doctype html><html><head><title>Slow favicon</title><link rel="icon" href="/favicon-slow.png"></head><body><h1>Slow favicon</h1></body></html>')
      return
    }
    if (parsed.pathname === '/favicon-b') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end('<!doctype html><html><head><title>Favicon B</title><link rel="icon" href="/favicon-missing.png"><link rel="icon" href="/favicon-b.png"></head><body><h1>Favicon B</h1></body></html>')
      return
    }
    if (parsed.pathname === '/favicon-none') {
      serveRootFavicon = false
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end('<!doctype html><html><head><title>No favicon</title><link rel="icon" href="/favicon-missing.png"></head><body><h1>No favicon</h1></body></html>')
      return
    }
    if (parsed.pathname === '/slow-page') {
      const requested = Number(parsed.searchParams.get('ms'))
      let delay = 800
      if (Number.isFinite(requested) && requested > 0) {
        delay = Math.min(requested, 15000)
      }
      setTimeout(() => {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
        res.end('<!doctype html><html><head><title>Slow page</title><link rel="icon" href="/favicon-a.png"></head><body><h1>Slow page</h1></body></html>')
      }, delay)
      return
    }
    if (parsed.pathname === '/favicon-default') {
      serveRootFavicon = true
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end('<!doctype html><html><head><title>Favicon default</title></head><body><h1>Favicon default</h1></body></html>')
      return
    }
    if (parsed.pathname === '/favicon-svg-only') {
      serveRootFavicon = true
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end('<!doctype html><html><head><title>Favicon SVG only</title><link rel="icon" type="image/svg+xml" href="/favicon-only.svg"></head><body><h1>Favicon SVG only</h1></body></html>')
      return
    }
    if (parsed.pathname === '/favicon-multi') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end('<!doctype html><html><head><title>Favicon multi</title><link rel="icon" href="/favicon-b.png"><link rel="icon" href="/favicon-a.png"></head><body><h1>Favicon multi</h1></body></html>')
      return
    }
    if (parsed.pathname === '/favicon-blob') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(`<!doctype html><html><head><title>Favicon blob</title><link id="icon" rel="icon" href="/favicon-a.png"><script>
        var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="blue"/></svg>';
        document.getElementById('icon').href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      </script></head><body><h1>Favicon blob</h1></body></html>`)
      return
    }
    if (parsed.pathname === '/favicon-blink') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(`<!doctype html><html><head><title>Favicon blink</title><link id="icon" rel="icon" href="/favicon-a.png"><script>
        var flip = false;
        setInterval(function () { flip = !flip; document.getElementById('icon').href = flip ? '/favicon-b.png' : '/favicon-a.png'; }, 250);
      </script></head><body><h1>Favicon blink</h1></body></html>`)
      return
    }
    if (parsed.pathname === '/favicon-dynamic') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(`<!doctype html><html><head><title>Favicon dynamic</title><link id="icon" rel="icon" href="/favicon-a.png"></head><body><h1>Favicon dynamic</h1><script>setTimeout(function () { document.getElementById('icon').href = '/favicon-b.png' }, 1200)</script></body></html>`)
      return
    }
    if (parsed.pathname === '/drm') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(`<!doctype html><html><head><title>DRM test</title></head><body>
        <h1 id="title">DRM test</h1>
        <script>
          if (navigator.requestMediaKeySystemAccess) {
            navigator.requestMediaKeySystemAccess('com.widevine.alpha', [{ initDataTypes: ['cenc'] }]).catch(function () {});
          }
        </script>
      </body></html>`)
      return
    }
    if (parsed.pathname === '/clearkey') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(`<!doctype html><html><head><title>Clear key test</title></head><body>
        <h1 id="title">Clear key test</h1>
        <script>
          if (navigator.requestMediaKeySystemAccess) {
            navigator.requestMediaKeySystemAccess('org.w3.clearkey', []).catch(function () {});
          }
        </script>
      </body></html>`)
      return
    }
    if (parsed.pathname === '/push-page') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(`<!doctype html><html><head><title>Push Test</title></head><body>
        <script>
          window.messages = [];
          navigator.serviceWorker.addEventListener('message', function (event) { window.messages.push(event.data); });
          window.ready = navigator.serviceWorker.register('/push-sw.js').then(function () { return navigator.serviceWorker.ready; });
          window.readLog = function () {
            return caches.open('push-log').then(function (cache) {
              return cache.keys().then(function (keys) {
                return Promise.all(keys.map(function (key) { return cache.match(key).then(function (r) { return r.json(); }); }));
              });
            });
          };
        </script>
      </body></html>`)
      return
    }
    if (parsed.pathname === '/push-sw.js') {
      res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' })
      res.end(`
        let counter = 0;
        self.addEventListener('install', function () { self.skipWaiting(); });
        self.addEventListener('activate', function (event) { event.waitUntil(self.clients.claim()); });
        async function tell(message) {
          const cache = await caches.open('push-log');
          counter += 1;
          await cache.put('/log/' + Date.now() + '-' + counter + '-' + Math.random(), new Response(JSON.stringify(message)));
          const all = await self.clients.matchAll({ includeUncontrolled: true });
          for (const client of all) { client.postMessage(message); }
        }
        self.addEventListener('push', function (event) {
          event.waitUntil((async function () {
            let text = null;
            let bytes = null;
            if (event.data) {
              bytes = Array.from(new Uint8Array(await event.data.arrayBuffer()));
              text = event.data.text();
            }
            let title = 'Push';
            let body = text || '';
            try { const json = JSON.parse(text); title = json.title || title; body = json.body || ''; } catch (e) {}
            await self.registration.showNotification(title, { body: body, tag: 'push-' + (title), data: { from: 'push' }, actions: [{ action: 'open', title: 'Open' }] });
            const shown = await self.registration.getNotifications();
            await tell({ type: 'push', text: text, bytes: bytes, shown: shown.map(function (n) { return n.title; }) });
          })());
        });
        self.addEventListener('notificationclick', function (event) {
          event.notification.close();
          event.waitUntil((async function () {
            await tell({ type: 'click', title: event.notification.title, action: event.action, data: event.notification.data });
            if (event.action === 'open') { await self.clients.openWindow('/another'); }
          })());
        });
        self.addEventListener('notificationclose', function (event) {
          event.waitUntil(tell({ type: 'close', title: event.notification.title }));
        });
      `)
      return
    }
    if (parsed.pathname === '/another') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end('<!doctype html><html><head><title>Another page</title></head><body><h1>Another</h1></body></html>')
      return
    }
    res.writeHead(404, { 'content-type': 'text/plain' })
    res.end('not found')
  })
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()))
  const address = server.address() as AddressInfo
  return {
    url: `http://127.0.0.1:${address.port}`,
    requests,
    close: () =>
      new Promise<void>((resolve) => {
        for (const stop of [...pendingSlow]) {
          stop()
        }
        server.close(() => resolve())
      })
  }
}
