import { randomInt } from 'node:crypto'
import { z } from 'zod'
import { Store, type SliceHandle } from '@/shared/main/store'
import type { UpdaterStoredState } from '../shared/types'

const updaterStoredSchema: z.ZodType<UpdaterStoredState> = z.object({
  channel: z.literal('stable'),
  autoCheck: z.boolean(),
  autoDownload: z.boolean(),
  skippedVersion: z.string().nullable(),
  lastCheckedAt: z.number().nullable(),
  rolloutBucket: z.number().int().min(0).max(99)
})

function defaultStored(): UpdaterStoredState {
  return {
    channel: 'stable',
    autoCheck: true,
    autoDownload: true,
    skippedVersion: null,
    lastCheckedAt: null,
    rolloutBucket: randomInt(0, 100)
  }
}

export class UpdaterRepo {
  private store: Store
  private handle: SliceHandle<UpdaterStoredState>

  constructor(dir: string, options?: { saveDelayMs?: number }) {
    this.store = new Store({ dir, fileName: 'updater.json', saveDelayMs: options?.saveDelayMs ?? 500 })
    this.handle = this.store.register<UpdaterStoredState>('updater', {
      version: 1,
      schema: updaterStoredSchema,
      createDefault: defaultStored
    })
  }

  load(): void {
    this.store.load()
  }

  flush(): void {
    this.store.flush()
  }

  wasRestored(): boolean {
    return this.store.isRestored('updater')
  }

  stored(): UpdaterStoredState {
    return this.handle.get()
  }

  update(mutate: (draft: UpdaterStoredState) => void): void {
    this.handle.update(mutate)
  }
}
