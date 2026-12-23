import type { WorkerEvent } from '../shared/contract'

export interface DispatchResult {
  ok: boolean
}

// Runs in the service worker's main world through contextBridge.executeInMainWorld, so the
// function is serialized: it must not reference anything outside its own body.
//
// Builds the event a site's `push`, `notificationclick`, `notificationclose` or
// `pushsubscriptionchange` handler expects, dispatches it and reports when every promise passed
// to waitUntil() has settled. The browser cannot create a trusted PushEvent here, so the event is
// an ExtendableEvent with its own waitUntil().
export function dispatchWorkerEvent(message: WorkerEvent, done: (result: DispatchResult) => void): void {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const scope = globalThis as any
  const Extendable = scope.ExtendableEvent
  if (typeof Extendable !== 'function') {
    done({ ok: false })
    return
  }
  const pending: Promise<unknown>[] = []
  let open = true

  function define(target: object, name: string, value: unknown): void {
    Object.defineProperty(target, name, { value, configurable: true, enumerable: true, writable: false })
  }

  let event: Event
  if (message.type === 'push') {
    event = new Extendable('push')
    const bytes = message.data ? new Uint8Array(message.data) : null
    const payload = {
      arrayBuffer(): ArrayBuffer {
        return bytes ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) : new ArrayBuffer(0)
      },
      bytes(): Uint8Array {
        return bytes ? new Uint8Array(bytes) : new Uint8Array(0)
      },
      blob(): Blob {
        return new Blob(bytes ? [bytes] : [])
      },
      text(): string {
        return bytes ? new TextDecoder().decode(bytes) : ''
      },
      json(): unknown {
        return JSON.parse(this.text())
      }
    }
    define(event, 'data', bytes ? payload : null)
  } else if (message.type === 'notificationclick' || message.type === 'notificationclose') {
    event = new Extendable(message.type)
    const make = scope.__polaMakeNotification
    define(event, 'notification', typeof make === 'function' ? make(message.notification) : message.notification)
    define(event, 'action', message.type === 'notificationclick' ? message.action : '')
  } else {
    event = new Extendable('pushsubscriptionchange')
  }

  define(event, 'waitUntil', function waitUntil(promise: unknown): void {
    if (!open) {
      throw new DOMException(
        'The event handler is already finished and no extend lifetime promises are outstanding.',
        'InvalidStateError'
      )
    }
    pending.push(Promise.resolve(promise))
  })

  let failed = false
  async function settle(): Promise<void> {
    let handled = 0
    while (handled < pending.length) {
      const batch = pending.slice(handled)
      handled = pending.length
      const results = await Promise.allSettled(batch)
      if (results.some((result) => result.status === 'rejected')) {
        failed = true
      }
    }
    open = false
  }

  try {
    scope.dispatchEvent(event)
  } catch {
    failed = true
  }
  settle().then(
    () => done({ ok: !failed }),
    () => done({ ok: false })
  )
}
