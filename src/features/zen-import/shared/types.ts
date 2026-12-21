export interface ZenImportCounts {
  spaces: number
  folders: number
  tabs: number
}

export interface ZenProfileOption {
  key: string
  name: string
}

export type ZenScanResult =
  | { status: 'missing' }
  | { status: 'denied' }
  | { status: 'failed'; error: string }
  | { status: 'ready'; profiles: ZenProfileOption[]; selectedKey: string; counts: ZenImportCounts }

export type ZenRunResult =
  | { status: 'cancelled' }
  | { status: 'imported'; counts: ZenImportCounts; skipped: number }
