import type { ClearDataOptions, Session } from 'electron'

const BROWSING_DATA_TYPES: NonNullable<ClearDataOptions['dataTypes']> = [
  'backgroundFetch',
  'cache',
  'cookies',
  'fileSystems',
  'indexedDB',
  'localStorage',
  'serviceWorkers'
]

export async function clearProfileData(profileSession: Session): Promise<void> {
  await profileSession.clearData({ dataTypes: [...BROWSING_DATA_TYPES] })
  await profileSession.clearAuthCache()
  await profileSession.clearHostResolverCache()
  await profileSession.clearStorageData({ storages: ['cookies'] })
}

export async function clearSiteData(profileSession: Session, origin: string): Promise<void> {
  await profileSession.clearData({ dataTypes: [...BROWSING_DATA_TYPES], origins: [origin] })
}
