import { describe, expect, it } from 'vitest'
import type { DownloadItemView } from '@/shared/common/types'
import { projectDownloadsForPersistence } from './projection'

function item(id: string, profileId: string): DownloadItemView {
  return {
    id,
    profileId,
    url: 'https://example.test/file',
    filename: id,
    path: `/tmp/${id}`,
    state: 'completed',
    receivedBytes: 1,
    totalBytes: 1,
    startedAt: 1,
    endedAt: 2
  }
}

describe('projectDownloadsForPersistence', () => {
  it('drops private downloads and keeps profile downloads', () => {
    const projected = projectDownloadsForPersistence([item('a', 'pr_1'), item('b', 'private'), item('c', 'pr_2')])
    expect(projected.map((entry) => entry.id)).toEqual(['a', 'c'])
  })
})
