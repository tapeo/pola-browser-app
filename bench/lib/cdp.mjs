import { sleep } from './stats.mjs'

export class CDP {
  constructor(wsUrl) {
    this.wsUrl = wsUrl
    this.id = 0
    this.pending = new Map()
    this.listeners = new Map()
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl)
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true })
      this.ws.addEventListener('error', reject, { once: true })
    })
    this.ws.addEventListener('close', () => {
      for (const pending of this.pending.values()) {
        pending.reject(new Error('CDP socket closed'))
      }
      this.pending.clear()
    })
    this.ws.addEventListener('message', (event) => {
      const message = JSON.parse(event.data)
      if (message.id && this.pending.has(message.id)) {
        const pending = this.pending.get(message.id)
        this.pending.delete(message.id)
        if (message.error) {
          pending.reject(new Error(JSON.stringify(message.error)))
        } else {
          pending.resolve(message.result)
        }
        return
      }
      if (message.method) {
        const handlers = this.listeners.get(message.method) || []
        for (const handler of handlers) {
          handler(message.params, message.sessionId)
        }
      }
    })
  }

  send(method, params = {}, sessionId = undefined) {
    const id = this.id + 1
    this.id = id
    const payload = { id, method, params }
    if (sessionId) {
      payload.sessionId = sessionId
    }
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        if (this.pending.delete(id)) {
          reject(new Error(`CDP timeout: ${method}`))
        }
      }, 60000)
      this.pending.set(id, {
        resolve: (value) => {
          clearTimeout(timer)
          resolve(value)
        },
        reject: (error) => {
          clearTimeout(timer)
          reject(error)
        }
      })
      this.ws.send(JSON.stringify(payload))
    })
  }

  on(method, handler) {
    const handlers = this.listeners.get(method)
    if (!handlers) {
      this.listeners.set(method, [handler])
      return
    }
    handlers.push(handler)
  }

  off(method, handler) {
    const handlers = this.listeners.get(method)
    if (!handlers) {
      return
    }
    const index = handlers.indexOf(handler)
    if (index >= 0) {
      handlers.splice(index, 1)
    }
  }

  close() {
    try {
      this.ws.close()
    } catch {
      return
    }
  }
}

export async function waitForCDP(port, timeoutMs = 30000) {
  const startedAt = performance.now()
  while (performance.now() - startedAt < timeoutMs) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`)
      if (response.ok) {
        return { version: await response.json(), ms: performance.now() - startedAt }
      }
    } catch {
    }
    await sleep(10)
  }
  throw new Error(`CDP timeout on port ${port}`)
}

export async function listTargets(port) {
  const response = await fetch(`http://127.0.0.1:${port}/json/list`)
  return response.json()
}

export async function connectCdp(wsUrl) {
  const cdp = new CDP(wsUrl)
  await cdp.connect()
  return cdp
}

export async function waitForTarget(port, matcher, timeoutMs = 30000) {
  const startedAt = performance.now()
  while (performance.now() - startedAt < timeoutMs) {
    try {
      const targets = await listTargets(port)
      const found = targets.find((target) => target.type === 'page' && target.webSocketDebuggerUrl && matcher(target))
      if (found) {
        return found
      }
    } catch {
    }
    await sleep(20)
  }
  throw new Error(`Target timeout on port ${port}`)
}

export async function connectPage(port, matcher, timeoutMs = 30000) {
  const target = await waitForTarget(port, matcher, timeoutMs)
  const cdp = await connectCdp(target.webSocketDebuggerUrl)
  return { target, cdp }
}

export function isPolaSidebar(target) {
  return target.url.includes('/sidebar/index.html')
}

export async function waitPolaSidebar(port, timeoutMs = 30000) {
  const deadline = performance.now() + timeoutMs
  while (performance.now() < deadline) {
    try {
      const targets = await listTargets(port)
      const sidebar = targets.find((target) => target.type === 'page' && isPolaSidebar(target))
      if (sidebar && sidebar.webSocketDebuggerUrl) {
        const cdp = await connectCdp(sidebar.webSocketDebuggerUrl)
        try {
          const result = await cdp.send('Runtime.evaluate', {
            expression: `Boolean(window.pola && typeof window.pola.invoke === 'function' && document.readyState === 'complete')`,
            returnByValue: true
          })
          if (result.result?.value === true) {
            return cdp
          }
        } catch {
        }
        cdp.close()
      }
    } catch {
    }
    await sleep(15)
  }
  throw new Error('Pola sidebar timeout')
}

export async function waitPolaReady(sidebarCdp) {
  await sidebarCdp.send('Runtime.evaluate', {
    expression: `new Promise((resolve) => {
      const off = window.pola.onView((view) => {
        if (view && view.ready && view.containerReady) {
          off()
          resolve(true)
        }
      })
    })`,
    awaitPromise: true,
    returnByValue: true
  })
}
