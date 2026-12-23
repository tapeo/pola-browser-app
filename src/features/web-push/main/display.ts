import { randomUUID } from 'node:crypto'
import { Notification } from 'electron'
import type { NativeImage } from 'electron'
import type { PushNotificationOptions, ShownNotificationData } from '../shared/contract'

export interface ShownNotification extends ShownNotificationData {
  profileId: string
  scope: string
  origin: string
  native: Notification
}

export interface DisplayDeps {
  isMac: boolean
  onClick(entry: ShownNotification, action: string): void
  onClose(entry: ShownNotification): void
}

// Native notifications raised on behalf of service workers.
export class NotificationCenter {
  private shown = new Map<string, ShownNotification>()

  constructor(private readonly deps: DisplayDeps) {}

  show(profileId: string, scope: string, origin: string, host: string, title: string, options: PushNotificationOptions, icon?: NativeImage): string {
    // A notification with the same tag replaces the previous one of the same site.
    if (options.tag) {
      for (const entry of [...this.shown.values()]) {
        if (entry.profileId === profileId && entry.scope === scope && entry.options.tag === options.tag) {
          this.close(entry.id)
        }
      }
    }
    const id = randomUUID()
    const actions = this.deps.isMac ? options.actions.slice(0, 4).map((action) => ({ type: 'button' as const, text: action.title })) : []
    // The site is always named: on macOS as the subtitle, elsewhere as a last line of the text.
    let body = options.body
    let subtitle = ''
    if (this.deps.isMac) {
      subtitle = host
    } else {
      body = body ? `${body}\n${host}` : host
    }
    const native = new Notification({
      title,
      subtitle,
      body,
      silent: options.silent === true,
      timeoutType: options.requireInteraction ? 'never' : 'default',
      ...(icon ? { icon } : {}),
      actions
    })
    const entry: ShownNotification = { id, title, options, profileId, scope, origin, native }
    native.on('click', () => {
      this.deps.onClick(entry, '')
    })
    native.on('action', (_event, index) => {
      const action = options.actions[index]
      this.deps.onClick(entry, action ? action.action : '')
    })
    native.on('close', () => {
      if (this.shown.get(id) === entry) {
        this.shown.delete(id)
        this.deps.onClose(entry)
      }
    })
    this.shown.set(id, entry)
    native.show()
    return id
  }

  list(profileId: string, scope: string, tag: string): ShownNotificationData[] {
    const result: ShownNotificationData[] = []
    for (const entry of this.shown.values()) {
      if (entry.profileId === profileId && entry.scope === scope && (!tag || entry.options.tag === tag)) {
        result.push({ id: entry.id, title: entry.title, options: entry.options })
      }
    }
    return result
  }

  all(): ShownNotification[] {
    return [...this.shown.values()]
  }

  get(id: string): ShownNotification | null {
    return this.shown.get(id) ?? null
  }

  close(id: string): void {
    const entry = this.shown.get(id)
    if (!entry) {
      return
    }
    this.shown.delete(id)
    try {
      entry.native.close()
    } catch {
      // already closed
    }
  }

  closeProfile(profileId: string): void {
    for (const entry of [...this.shown.values()]) {
      if (entry.profileId === profileId) {
        this.close(entry.id)
      }
    }
  }

  closeOrigin(profileId: string, origin: string): void {
    for (const entry of [...this.shown.values()]) {
      if (entry.profileId === profileId && entry.origin === origin) {
        this.close(entry.id)
      }
    }
  }
}
