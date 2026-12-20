import type { CommandRegistry } from '@/shared/main/commands'
import type { EventBus } from '@/shared/main/events'
import type { LayoutRegistry } from '@/shared/main/layout'
import type { Store } from '@/shared/main/store'
import type { ViewRegistry } from '@/shared/main/view'
import type { UiEvent } from '@/shared/common/types'

export interface UiChannel {
  notify(): void
  push(event: UiEvent): void
}

export interface FeatureContext {
  store: Store
  commands: CommandRegistry
  events: EventBus
  layout: LayoutRegistry
  view: ViewRegistry
  ui: UiChannel
  log(message: string): void
  version: string
}

export interface Feature {
  name: string
  setup(ctx: FeatureContext): void | Promise<void>
  start?(ctx: FeatureContext): void | Promise<void>
  stop?(): void | Promise<void>
  deferred?: boolean
}
