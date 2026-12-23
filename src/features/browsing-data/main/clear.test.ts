import type { Session } from 'electron'
import { describe, expect, it, vi } from 'vitest'

import { clearProfileData, clearSiteData } from './clear'

function fakeSession() {
  return {
    clearData: vi.fn(async (_options?: Electron.ClearDataOptions) => undefined),
    clearAuthCache: vi.fn(async () => undefined),
    clearHostResolverCache: vi.fn(async () => undefined),
    clearStorageData: vi.fn(async (_options?: Electron.ClearStorageDataOptions) => undefined)
  }
}

const WEB_DATA_TYPES = [
  'backgroundFetch',
  'cache',
  'cookies',
  'fileSystems',
  'indexedDB',
  'localStorage',
  'serviceWorkers'
]

describe('clearing browsing data', () => {
  it('names every data type for a profile and never removes downloads', async () => {
    const session = fakeSession()
    await clearProfileData(session as unknown as Session)
    expect(session.clearData.mock.calls).toEqual([[{ dataTypes: WEB_DATA_TYPES }]])
    expect(session.clearStorageData.mock.calls).toEqual([[{ storages: ['cookies'] }]])
    expect(session.clearAuthCache).toHaveBeenCalledOnce()
    expect(session.clearHostResolverCache).toHaveBeenCalledOnce()
  })

  it('limits a site to its origin and leaves the rest of the session alone', async () => {
    const session = fakeSession()
    await clearSiteData(session as unknown as Session, 'https://mail.google.com')
    expect(session.clearData.mock.calls).toEqual([
      [{ dataTypes: WEB_DATA_TYPES, origins: ['https://mail.google.com'] }]
    ])
    expect(session.clearStorageData).not.toHaveBeenCalled()
    expect(session.clearAuthCache).not.toHaveBeenCalled()
    expect(session.clearHostResolverCache).not.toHaveBeenCalled()
  })
})
