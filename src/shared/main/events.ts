export type EventHandler = (payload: unknown) => void

export class EventBus {
  private handlers = new Map<string, Set<EventHandler>>()

  on(event: string, handler: EventHandler): () => void {
    let set = this.handlers.get(event)
    if (!set) {
      set = new Set()
      this.handlers.set(event, set)
    }
    set.add(handler)
    return () => {
      set.delete(handler)
    }
  }

  emit(event: string, payload?: unknown): void {
    const set = this.handlers.get(event)
    if (!set) {
      return
    }
    for (const handler of [...set]) {
      try {
        handler(payload)
      } catch (error) {
        console.error('[pola] event handler failed', error)
      }
    }
  }
}

export interface TabClosedEvent {
  tabId: string
}

export interface TabActivatedEvent {
  tabId: string | null
}
