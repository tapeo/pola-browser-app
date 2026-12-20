export type DefaultBrowserState = 'checking' | 'default' | 'other' | 'outside-applications' | 'unavailable'

export interface DefaultBrowserStatus {
  state: DefaultBrowserState
  currentName: string | null
}
