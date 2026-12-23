import type { ViewState } from '@/shared/common/types'

export type ViewProvider = () => Record<string, unknown>

export class ViewRegistry {
  private providers: ViewProvider[] = []
  private base: (() => Partial<ViewState>) | null = null

  register(provider: ViewProvider): void {
    this.providers.push(provider)
  }

  setBase(provider: () => Partial<ViewState>): void {
    this.base = provider
  }

  build(): ViewState {
    const base = this.base ? this.base() : {}
    const merged: Record<string, unknown> = { ...base }
    for (const provider of this.providers) {
      // One failing provider must not drop the state of the others or reach the timer that broadcasts it.
      try {
        Object.assign(merged, provider())
      } catch (error) {
        console.error('[pola] view provider failed', error)
      }
    }
    return merged as unknown as ViewState
  }
}
