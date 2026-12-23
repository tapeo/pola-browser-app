import { z } from 'zod'
import { Store, type SliceHandle } from '@/shared/main/store'

export interface LicenseStored {
  keyBlob: string | null
  keyTail: string
  instanceId: string | null
  email: string
  productId: string
  activatedAt: number | null
  verifiedAt: number | null
  trialStartedAt: number | null
  revoked: boolean
}

const licenseStoredSchema: z.ZodType<LicenseStored> = z.object({
  keyBlob: z.string().nullable(),
  keyTail: z.string(),
  instanceId: z.string().nullable(),
  email: z.string(),
  productId: z.string(),
  activatedAt: z.number().nullable(),
  verifiedAt: z.number().nullable(),
  trialStartedAt: z.number().nullable(),
  revoked: z.boolean()
})

function defaultStored(): LicenseStored {
  return {
    keyBlob: null,
    keyTail: '',
    instanceId: null,
    email: '',
    productId: '',
    activatedAt: null,
    verifiedAt: null,
    trialStartedAt: null,
    revoked: false
  }
}

export class LicenseRepo {
  private store: Store
  private handle: SliceHandle<LicenseStored>

  constructor(dir: string, options?: { saveDelayMs?: number }) {
    this.store = new Store({ dir, fileName: 'license.json', saveDelayMs: options?.saveDelayMs ?? 500 })
    this.handle = this.store.register<LicenseStored>('license', {
      version: 1,
      schema: licenseStoredSchema,
      createDefault: defaultStored
    })
  }

  load(): void {
    this.store.load()
  }

  flush(): void {
    this.store.flush()
  }

  stored(): LicenseStored {
    return this.handle.get()
  }

  update(mutate: (draft: LicenseStored) => void): void {
    this.handle.update(mutate)
  }

  clearActivation(revoked: boolean): void {
    this.update((draft) => {
      draft.keyBlob = null
      draft.keyTail = ''
      if (!revoked) {
        draft.instanceId = null
        draft.email = ''
        draft.productId = ''
      }
      draft.activatedAt = null
      draft.verifiedAt = null
      draft.revoked = revoked
    })
  }
}
