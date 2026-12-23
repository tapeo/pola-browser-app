export type ReaderTheme = 'auto' | 'light' | 'sepia' | 'dark'

export type ReaderFont = 'serif' | 'sans'

export interface ReaderPrefs {
  theme: ReaderTheme
  font: ReaderFont
  size: number
}

export interface ReaderLabels {
  close: string
  textSettings: string
  smallerText: string
  largerText: string
  font: string
  serif: string
  sansSerif: string
  theme: string
  auto: string
  light: string
  sepia: string
  dark: string
  readingTime: string
  notFound: string
  readingView: string
}

export interface ReaderOpenRequest {
  locale: string
  labels: ReaderLabels
  prefs: ReaderPrefs
}

export interface ReaderViewOptions extends ReaderOpenRequest {
  onPrefs: (prefs: ReaderPrefs) => void
  onClose: () => void
}

export interface ReaderViewApi {
  open(options: ReaderViewOptions): boolean
  close(): void
}
