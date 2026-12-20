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
  | { found: false }
  | { found: true; error: string }
  | { found: true; profiles: ZenProfileOption[]; selectedKey: string; counts: ZenImportCounts }

export type ZenRunResult =
  | { status: 'cancelled' }
  | { status: 'imported'; counts: ZenImportCounts; skipped: number }
