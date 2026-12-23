#!/usr/bin/env node
// A local Web Push test bench: a page that subscribes, and a server that sends real pushes
// (VAPID, aes128gcm) through the push service the browser chose. Development tool, not shipped.
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'

const PORT = Number(process.env.PORT ?? 8765)
const KEY_FILE = path.join(os.tmpdir(), 'pola-push-demo-vapid.json')
const subscriptions = new Map()

function loadVapid() {
  try {
    const stored = JSON.parse(fs.readFileSync(KEY_FILE, 'utf8'))
    const privateKey = crypto.createPrivateKey({ key: stored, format: 'jwk' })
    return { privateKey, publicKey: Buffer.from(stored.publicKey, 'base64url') }
  } catch {
    const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
    const jwk = privateKey.export({ format: 'jwk' })
    const publicKey = Buffer.concat([Buffer.from([4]), Buffer.from(jwk.x, 'base64url'), Buffer.from(jwk.y, 'base64url')])
    fs.writeFileSync(KEY_FILE, JSON.stringify({ ...jwk, publicKey: publicKey.toString('base64url') }), { mode: 0o600 })
    return { privateKey, publicKey }
  }
}

const vapid = loadVapid()

function vapidHeader(endpoint) {
  const audience = new URL(endpoint).origin
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const unsigned = `${encode({ typ: 'JWT', alg: 'ES256' })}.${encode({ aud: audience, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'mailto:push-demo@example.invalid' })}`
  const signature = crypto.sign('sha256', Buffer.from(unsigned), { key: vapid.privateKey, dsaEncoding: 'ieee-p1363' })
  return `vapid t=${unsigned}.${signature.toString('base64url')}, k=${vapid.publicKey.toString('base64url')}`
}

function hkdf(ikm, salt, info, length) {
  return Buffer.from(crypto.hkdfSync('sha256', ikm, salt, info, length))
}

// RFC 8291 aes128gcm, one record.
function encrypt(plaintext, userPublicKey, auth) {
  const sender = crypto.createECDH('prime256v1')
  sender.generateKeys()
  const senderPublic = sender.getPublicKey()
  const salt = crypto.randomBytes(16)
  const secret = sender.computeSecret(userPublicKey)
  const ikm = hkdf(secret, auth, Buffer.concat([Buffer.from('WebPush: info\0'), userPublicKey, senderPublic]), 32)
  const key = hkdf(ikm, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16)
  const nonce = hkdf(ikm, salt, Buffer.from('Content-Encoding: nonce\0'), 12)
  const cipher = crypto.createCipheriv('aes-128-gcm', key, nonce)
  const body = Buffer.concat([cipher.update(Buffer.concat([plaintext, Buffer.from([2])])), cipher.final(), cipher.getAuthTag()])
  const header = Buffer.alloc(21 + senderPublic.length)
  salt.copy(header, 0)
  header.writeUInt32BE(4096, 16)
  header[20] = senderPublic.length
  senderPublic.copy(header, 21)
  return Buffer.concat([header, body])
}

async function sendOne(subscription, payload) {
  const headers = { ttl: '60', authorization: vapidHeader(subscription.endpoint), urgency: 'high' }
  let body
  if (payload !== null) {
    body = encrypt(Buffer.from(payload), Buffer.from(subscription.keys.p256dh, 'base64url'), Buffer.from(subscription.keys.auth, 'base64url'))
    headers['content-encoding'] = 'aes128gcm'
    headers['content-type'] = 'application/octet-stream'
  }
  const response = await fetch(subscription.endpoint, { method: 'POST', headers, body })
  return { status: response.status, text: (await response.text()).slice(0, 200) }
}

async function sendAll(payload) {
  const results = []
  for (const [endpoint, subscription] of subscriptions) {
    const result = await sendOne(subscription, payload)
    if (result.status === 404 || result.status === 410) {
      subscriptions.delete(endpoint)
    }
    results.push({ endpoint: `${new URL(endpoint).host}/…${endpoint.slice(-8)}`, ...result })
  }
  return results
}

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><title>Pola push demo</title>
<style>body{font:15px system-ui;max-width:640px;margin:2rem auto;padding:0 1rem}button{margin:.2rem}input{width:100%;margin:.2rem 0;padding:.3rem}pre{background:#8881;padding:.6rem;min-height:8rem;white-space:pre-wrap}</style></head>
<body><h1>Pola push demo</h1>
<p>Permission: <b id="perm"></b> · Subscription: <b id="sub">none</b></p>
<button id="subscribe">Subscribe</button><button id="unsubscribe">Unsubscribe</button><button id="unregister">Unregister worker</button>
<hr><input id="title" value="Hello from the demo"><input id="body" value="A real web push, encrypted end to end">
<button data-mode="now">Send now</button><button data-mode="later">Send in 15 s (switch tab or close this one)</button>
<button data-mode="empty">Send without data</button><button data-mode="many">Send 3 (same tag)</button>
<pre id="log"></pre>
<script>
var log = function (text) { document.getElementById('log').textContent = new Date().toLocaleTimeString() + ' ' + text + '\\n' + document.getElementById('log').textContent }
var perm = function () { document.getElementById('perm').textContent = Notification.permission }
perm()
var ready = navigator.serviceWorker.register('/sw.js').then(function () { return navigator.serviceWorker.ready })
navigator.serviceWorker.addEventListener('message', function (event) { log('worker: ' + JSON.stringify(event.data)) })
function b64(text) { var raw = atob(text.replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(raw, function (c) { return c.charCodeAt(0) }) }
function show(sub) { document.getElementById('sub').textContent = sub ? sub.endpoint.slice(0, 48) + '…' : 'none' }
ready.then(function (reg) { return reg.pushManager.getSubscription() }).then(show)
document.getElementById('subscribe').onclick = async function () {
  try {
    var reg = await ready
    var key = await (await fetch('/vapid')).text()
    var old = await reg.pushManager.getSubscription()
    if (old) { await old.unsubscribe() }
    var sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(key) })
    await fetch('/subscribe', { method: 'POST', body: JSON.stringify(sub) })
    show(sub); perm(); log('subscribed')
  } catch (error) { perm(); log('subscribe failed: ' + error.name + ': ' + error.message) }
}
document.getElementById('unsubscribe').onclick = async function () {
  var reg = await ready
  var sub = await reg.pushManager.getSubscription()
  if (sub) { await fetch('/unsubscribe', { method: 'POST', body: JSON.stringify(sub) }); log('unsubscribed: ' + (await sub.unsubscribe())) }
  show(null)
}
document.getElementById('unregister').onclick = async function () { log('unregistered: ' + (await (await ready).unregister())) }
document.querySelectorAll('[data-mode]').forEach(function (button) {
  button.onclick = async function () {
    var response = await fetch('/send', { method: 'POST', body: JSON.stringify({ mode: button.dataset.mode, title: document.getElementById('title').value, body: document.getElementById('body').value }) })
    log('server: ' + JSON.stringify(await response.json()))
  }
})
</script></body></html>`

const WORKER = `
self.addEventListener('install', function () { self.skipWaiting() })
self.addEventListener('activate', function (event) { event.waitUntil(self.clients.claim()) })
async function tell(message) {
  var all = await self.clients.matchAll({ includeUncontrolled: true })
  all.forEach(function (client) { client.postMessage(message) })
}
self.addEventListener('push', function (event) {
  var data = null
  if (event.data) { try { data = event.data.json() } catch (e) { data = { title: 'Text push', body: event.data.text() } } }
  var title = data ? data.title : 'Push without data'
  var options = { body: data ? data.body : 'The worker received an empty push.', tag: data && data.tag, icon: '/icon.svg', actions: [{ action: 'open', title: 'Open' }], data: { url: '/' } }
  event.waitUntil(self.registration.showNotification(title, options).then(function () { return tell({ push: title }) }))
})
self.addEventListener('notificationclick', function (event) {
  event.notification.close()
  event.waitUntil(tell({ click: event.notification.title, action: event.action }).then(function () {
    return self.clients.matchAll({ type: 'window' }).then(function (windows) {
      if (windows.length && windows[0].focus) { return windows[0].focus() }
      return self.clients.openWindow('/?from=' + (event.action || 'click'))
    })
  }))
})
`

const ICON = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#6d5dfc"/><text x="32" y="43" font-size="34" text-anchor="middle" fill="#fff" font-family="sans-serif">P</text></svg>'

function readBody(req) {
  return new Promise((resolve) => {
    const chunks = []
    req.on('data', (chunk) => chunks.push(chunk))
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
  })
}

function json(res, value) {
  res.writeHead(200, { 'content-type': 'application/json' })
  res.end(JSON.stringify(value))
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost')
  try {
    if (url.pathname === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
      res.end(PAGE)
    } else if (url.pathname === '/sw.js') {
      res.writeHead(200, { 'content-type': 'text/javascript' })
      res.end(WORKER)
    } else if (url.pathname === '/icon.svg') {
      res.writeHead(200, { 'content-type': 'image/svg+xml' })
      res.end(ICON)
    } else if (url.pathname === '/vapid') {
      res.writeHead(200, { 'content-type': 'text/plain' })
      res.end(vapid.publicKey.toString('base64url'))
    } else if (url.pathname === '/subscribe' && req.method === 'POST') {
      const subscription = JSON.parse(await readBody(req))
      subscriptions.set(subscription.endpoint, subscription)
      json(res, { ok: true, count: subscriptions.size })
    } else if (url.pathname === '/unsubscribe' && req.method === 'POST') {
      subscriptions.delete(JSON.parse(await readBody(req)).endpoint)
      json(res, { ok: true })
    } else if (url.pathname === '/send' && req.method === 'POST') {
      const { mode, title, body } = JSON.parse(await readBody(req))
      const message = (extra) => JSON.stringify({ title, body, ...extra })
      if (mode === 'later') {
        setTimeout(() => sendAll(message({ tag: 'later' })).then((r) => console.log('sent later', JSON.stringify(r))), 15000)
        json(res, { scheduled: 15 })
      } else if (mode === 'empty') {
        json(res, await sendAll(null))
      } else if (mode === 'many') {
        const all = []
        for (let index = 1; index <= 3; index += 1) {
          all.push(...(await sendAll(message({ title: `${title} ${index}`, tag: 'same' }))))
        }
        json(res, all)
      } else {
        json(res, await sendAll(message({ tag: String(Date.now()) })))
      }
    } else {
      res.writeHead(404).end('not found')
    }
  } catch (error) {
    res.writeHead(500, { 'content-type': 'text/plain' })
    res.end(String(error))
  }
})

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Push demo: http://127.0.0.1:${PORT}/ (VAPID key kept in ${KEY_FILE})`)
})
