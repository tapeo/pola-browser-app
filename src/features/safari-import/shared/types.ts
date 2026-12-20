export interface SafariImportCounts {
  bookmarks: number
  folders: number
}

export type SafariScanResult =
  | { status: 'missing' }
  | { status: 'denied' }
  | { status: 'failed'; error: string }
  | { status: 'ready'; counts: SafariImportCounts; spaceName: string; truncated: number }

export type SafariRunResult =
  | { status: 'cancelled' }
  | { status: 'imported'; counts: SafariImportCounts; skipped: number; truncated: number; spaceName: string }
