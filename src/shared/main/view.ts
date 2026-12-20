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
      Object.assign(merged, provider())
    }
    return merged as unknown as ViewState
  }
}
