import { randomUUID } from 'node:crypto'
import type { ServiceWorkerMain, Session } from 'electron'
import type { WorkerEvent } from '../shared/contract'
import { WORKER_EVENT_CHANNEL } from '../shared/contract'

// The longest a service worker is kept alive for one event.
export const WORKER_EVENT_TIMEOUT_MS = 5 * 60 * 1000

type Waiter = (ok: boolean) => void

const waiters = new Map<string, Waiter>()

export type WorkerEventInput =
  | { type: 'push'; data: Uint8Array | null }
  | Omit<Extract<WorkerEvent, { type: 'notificationclick' }>, 'id'>
  | Omit<Extract<WorkerEvent, { type: 'notificationclose' }>, 'id'>
  | { type: 'pushsubscriptionchange' }

// Called when the worker reports that every waitUntil() promise of an event has settled.
export function finishWorkerEvent(id: string, ok: boolean): void {
  const waiter = waiters.get(id)
  if (waiter) {
    waiters.delete(id)
    waiter(ok)
  }
}

// Starts the service worker of a scope if needed, delivers the event and keeps the worker alive
// until the site is done with it. `delivered` is false when no such worker can be started.
export async function deliverWorkerEvent(
  profileSession: Session,
  scope: string,
  event: WorkerEventInput,
  timeoutMs: number = WORKER_EVENT_TIMEOUT_MS
): Promise<{ delivered: boolean; ok: boolean }> {
  let worker: ServiceWorkerMain
  try {
    worker = await profileSession.serviceWorkers.startWorkerForScope(scope)
  } catch {
    return { delivered: false, ok: false }
  }
  const id = randomUUID()
  const task = worker.startTask()
  try {
    const finished = new Promise<boolean>((resolve) => {
      const timer = setTimeout(() => {
        waiters.delete(id)
        resolve(false)
      }, timeoutMs)
      waiters.set(id, (ok) => {
        clearTimeout(timer)
        resolve(ok)
      })
    })
    try {
      worker.send(WORKER_EVENT_CHANNEL, { ...event, id })
    } catch {
      waiters.delete(id)
      return { delivered: false, ok: false }
    }
    return { delivered: true, ok: await finished }
  } finally {
    try {
      task.end()
    } catch {
      // the worker is already gone
    }
  }
}
