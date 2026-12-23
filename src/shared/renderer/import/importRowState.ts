export type ImportStatus = 'checking' | 'missing' | 'denied' | 'failed' | 'ready'

export type ImportRowState =
  | 'checking'
  | 'ready'
  | 'imported'
  | 'missing'
  | 'needs-access'
  | 'access-opened'
  | 'unreadable'
  | 'import-failed'

export interface ImportRowInput {
  status: ImportStatus
  hasCounts: boolean
  imported: boolean
  hasError: boolean
  accessOpened: boolean
}

export function importRowState({ status, hasCounts, imported, hasError, accessOpened }: ImportRowInput): ImportRowState {
  if (imported) {
    return 'imported'
  }
  if (status === 'missing') {
    return 'missing'
  }
  if (status === 'denied') {
    if (accessOpened) {
      return 'access-opened'
    }
    return 'needs-access'
  }
  if (status === 'failed') {
    return 'unreadable'
  }
  if (status === 'ready' && hasError) {
    return 'import-failed'
  }
  if (hasCounts) {
    return 'ready'
  }
  return 'checking'
}
