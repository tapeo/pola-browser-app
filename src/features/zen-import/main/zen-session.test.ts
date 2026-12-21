import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

import { describe, expect, it, vi } from 'vitest'

import { FORMAT_ERROR, ZenAccessError, ZenSessionError, loadZenSession, parseZenSession } from './zen-session'

function literalBlock(payload: Buffer): Buffer {
  const parts: number[] = []
  if (payload.length < 15) {
    parts.push(payload.length << 4)
  } else {
    parts.push(15 << 4)
    let remaining = payload.length - 15
    while (remaining >= 255) {
      parts.push(255)
      remaining -= 255
    }
    parts.push(remaining)
  }
  for (const byte of payload) {
    parts.push(byte)
  }
  return Buffer.from(parts)
}

function encodeSession(value: unknown): Buffer {
  const payload = Buffer.from(JSON.stringify(value), 'utf8')
  const header = Buffer.alloc(12)
  Buffer.from('mozLz40\0', 'latin1').copy(header, 0)
  header.writeUInt32LE(payload.length, 8)
  return Buffer.concat([header, literalBlock(payload)])
}

describe('zen session parsing', () => {
  it('parses spaces, folders and tabs and skips malformed items', () => {
    const session = parseZenSession({
      tabs: [
        {
          entries: [{ url: 'https://example.com', title: 'Example', extra: true }],
          index: 1,
          pinned: true,
          zenWorkspace: '{s1}',
          image: 'data:image/png;base64,abc',
          lastAccessed: 10,
          unknown: 'kept'
        },
        { entries: 'broken' }
      ],
      folders: [{ id: 'f1', name: 'Folder', parentId: null, workspaceId: '{s1}', collapsed: true }, { name: 'No id' }],
      spaces: [{ uuid: '{s1}', name: 'Space', icon: '🇯🇵' }, { name: 'Broken space' }]
    })
    expect(session.spaces).toEqual([{ uuid: '{s1}', name: 'Space', icon: '🇯🇵' }])
    expect(session.folders).toEqual([
      { id: 'f1', name: 'Folder', collapsed: true, parentId: null, workspaceId: '{s1}' }
    ])
    expect(session.tabs).toEqual([
      {
        entries: [{ url: 'https://example.com', title: 'Example' }],
        index: 1,
        pinned: true,
        groupId: null,
        workspaceId: '{s1}',
        essential: false,
        empty: false,
        image: 'data:image/png;base64,abc',
        lastAccessed: 10
      }
    ])
    expect(session.invalidTabs).toBe(1)
    expect(session.invalidFolders).toBe(1)
  })

  it('falls back to the first recovery window with spaces', () => {
    const session = parseZenSession({
      windows: [
        { tabs: [], folders: [], spaces: [] },
        {
          tabs: [{ entries: [{ url: 'https://example.com' }] }],
          folders: [],
          spaces: [{ uuid: '{s1}', name: 'Work' }]
        }
      ]
    })
    expect(session.spaces).toEqual([{ uuid: '{s1}', name: 'Work', icon: '' }])
    expect(session.tabs.length).toBe(1)
  })

  it('rejects files that do not look like a session', () => {
    expect(() => parseZenSession({ tabs: [] })).toThrow(ZenSessionError)
    expect(() => parseZenSession({ tabs: [] })).toThrow(FORMAT_ERROR)
    expect(() => parseZenSession({ windows: [] })).toThrow(FORMAT_ERROR)
  })

  it('reports a permission error as a Zen access error', async () => {
    const spy = vi.spyOn(fs.promises, 'readFile').mockRejectedValue(Object.assign(new Error('denied'), { code: 'EPERM' }))
    try {
      await expect(loadZenSession('/blocked/zen-sessions.jsonlz4')).rejects.toBeInstanceOf(ZenAccessError)
    } finally {
      spy.mockRestore()
    }
  })

  it('reads a compressed session file and reports broken files', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-zen-session-'))
    try {
      const file = path.join(dir, 'zen-sessions.jsonlz4')
      fs.writeFileSync(
        file,
        encodeSession({ tabs: [], folders: [], spaces: [{ uuid: '{s1}', name: 'Home' }] })
      )
      const loaded = await loadZenSession(file)
      expect(loaded.spaces[0].name).toBe('Home')

      const badFormat = path.join(dir, 'bad.jsonlz4')
      fs.writeFileSync(badFormat, encodeSession({ nope: true }))
      await expect(loadZenSession(badFormat)).rejects.toThrow(FORMAT_ERROR)

      const missing = path.join(dir, 'missing.jsonlz4')
      await expect(loadZenSession(missing)).rejects.toThrow('Could not read the Zen session file')
    } finally {
      fs.rmSync(dir, { recursive: true, force: true })
    }
  })
})
