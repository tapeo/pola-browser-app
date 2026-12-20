import type {
  UpdaterCapability,
  UpdaterReleaseView,
  UpdaterStatus,
  UpdaterView
} from '@/shared/common/types'

export type { UpdaterCapability, UpdaterReleaseView, UpdaterStatus, UpdaterView }

export interface UpdaterStoredState {
  channel: 'stable'
  autoCheck: boolean
  autoDownload: boolean
  skippedVersion: string | null
  lastCheckedAt: number | null
  rolloutBucket: number
}
