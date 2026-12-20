import { describe, expect, it } from 'vitest'
import { decideSync } from './conflict'

describe('sync conflict decision', () => {
  const base = {
    mode: 'auto' as const,
    remote: { modifiedAt: 1000, contentHash: 'remote' },
    lastKnownRemoteModifiedAt: 500,
    lastLocalHash: 'local',
    localHash: 'local',
    freshInstall: false
  }

  it('uploads when there is no remote copy', () => {
    expect(decideSync({ ...base, remote: null })).toBe('upload')
  })

  it('uploads when the remote is unchanged and local changed', () => {
    expect(decideSync({ ...base, remote: { modifiedAt: 400, contentHash: 'remote' }, localHash: 'new-local' })).toBe('upload')
  })

  it('does nothing when nothing changed', () => {
    expect(decideSync({ ...base, remote: { modifiedAt: 400, contentHash: 'remote' } })).toBe('noop')
  })

  it('does nothing when the remote changed but has the same hash', () => {
    expect(decideSync({ ...base, remote: { modifiedAt: 2000, contentHash: 'local' } })).toBe('noop')
  })

  it('prompts on a changed remote with different content', () => {
    expect(decideSync({ ...base, localHash: 'new-local' })).toBe('conflict')
  })

  it('downloads automatically on a fresh install with a remote copy', () => {
    expect(decideSync({ ...base, freshInstall: true, lastKnownRemoteModifiedAt: null })).toBe('download')
  })

  it('prompts instead of downloading when this install already synced with Drive', () => {
    expect(decideSync({ ...base, freshInstall: true, mode: 'auto' })).toBe('conflict')
  })

  it('forces manual upload and download', () => {
    expect(decideSync({ ...base, mode: 'upload' })).toBe('forceUpload')
    expect(decideSync({ ...base, mode: 'download' })).toBe('forceDownload')
  })
})
