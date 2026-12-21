export interface ChromeImportCounts {
  bookmarks: number
  folders: number
}

export interface ChromeProfileOption {
  key: string
  name: string
}

export type ChromeScanResult =
  | { status: 'missing' }
  | { status: 'denied' }
  | {
      status: 'failed'
      error: string
      profiles?: ChromeProfileOption[]
      selectedKey?: string
    }
  | {
      status: 'ready'
      profiles: ChromeProfileOption[]
      selectedKey: string
      counts: ChromeImportCounts
      spaceName: string
      truncated: number
    }

export type ChromeRunResult =
  | { status: 'cancelled' }
  | {
      status: 'imported'
      counts: ChromeImportCounts
      skipped: number
      truncated: number
      spaceName: string
    }
