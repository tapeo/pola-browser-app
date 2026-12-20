export type SyncMode = 'auto' | 'now' | 'upload' | 'download'

export interface RemoteRef {
  modifiedAt: number
  contentHash: string
}

export interface ConflictInput {
  mode: SyncMode
  remote: RemoteRef | null
  lastKnownRemoteModifiedAt: number | null
  lastLocalHash: string | null
  localHash: string
  freshInstall: boolean
}

export type SyncAction = 'upload' | 'download' | 'noop' | 'conflict' | 'forceUpload' | 'forceDownload'

export function decideSync(input: ConflictInput): SyncAction {
  if (input.mode === 'upload') {
    return 'forceUpload'
  }
  if (input.mode === 'download') {
    return 'forceDownload'
  }
  if (!input.remote) {
    return 'upload'
  }
  const remoteChanged =
    input.lastKnownRemoteModifiedAt === null || input.remote.modifiedAt > input.lastKnownRemoteModifiedAt
  if (remoteChanged) {
    if (input.remote.contentHash === input.localHash) {
      return 'noop'
    }
    if (input.freshInstall && input.lastKnownRemoteModifiedAt === null) {
      return 'download'
    }
    return 'conflict'
  }
  if (input.lastLocalHash === input.localHash) {
    return 'noop'
  }
  return 'upload'
}
