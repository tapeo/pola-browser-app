export interface ArcImportCounts {
  spaces: number
  folders: number
  tabs: number
  favorites: number
}

export interface ArcProfileOption {
  key: string
  name: string
}

export type ArcScanResult =
  | { status: 'missing' }
  | { status: 'denied' }
  | { status: 'failed'; error: string }
  | { status: 'ready'; profiles: ArcProfileOption[]; selectedKey: string; counts: ArcImportCounts; truncated: number }

export type ArcRunResult =
  | { status: 'cancelled' }
  | { status: 'imported'; counts: ArcImportCounts; skipped: number; truncated: number }
