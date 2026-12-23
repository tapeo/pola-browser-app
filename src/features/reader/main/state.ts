import type { ReaderView } from '@/shared/common/types'
import { readerReportSchema } from '../shared/schema'

const IDLE: ReaderView = { available: false, open: false }

export class ReaderStates {
  private states = new Map<number, ReaderView>()

  get(contentsId: number): ReaderView {
    return this.states.get(contentsId) ?? IDLE
  }

  report(contentsId: number, raw: unknown): boolean {
    const parsed = readerReportSchema.safeParse(raw)
    if (!parsed.success) {
      return false
    }
    const current = this.get(contentsId)
    if (current.available === parsed.data.available && current.open === parsed.data.open) {
      return false
    }
    this.states.set(contentsId, parsed.data)
    return true
  }

  reset(contentsId: number): boolean {
    return this.states.delete(contentsId)
  }
}
