import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { z } from 'zod'
import type { SliceRegistration } from '@/shared/main/store'
import { sanitizeDeviceName, syncsKeybindingsFile } from '../shared/scope'
import { syncTextsFor } from '../shared/texts'
import type { RemoteSliceData, SyncEnvelope } from '../shared/types'
import { applyPending, stagePending } from './apply'
import { readSyncedFiles } from './payload'

const tempDirs: string[] = []

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pola-sync-platform-'))
  tempDirs.push(dir)
  return dir
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!
    fs.rmSync(dir, { recursive: true, force: true })
  }
})

function minimalRegistrations(): SliceRegistration[] {
  return [
    { name: 'profiles', version: 1, schema: z.any() },
    { name: 'tabs', version: 1, schema: z.any() },
    { name: 'spaces', version: 1, schema: z.any() },
    { name: 'themes', version: 1, schema: z.any() },
    { name: 'panel', version: 1, schema: z.any() },
    { name: 'settings', version: 1, schema: z.any() }
  ]
}

describe('cross-OS cloud sync', () => {
  it('syncs keybindings.json on darwin and keeps it local on Windows', () => {
    expect(syncsKeybindingsFile('darwin')).toBe(true)
    expect(syncsKeybindingsFile('win32')).toBe(false)

    const dir = makeTempDir()
    fs.writeFileSync(path.join(dir, 'keybindings.json'), '{"tabs.new":"Ctrl+T"}\n', 'utf8')
    expect(readSyncedFiles(dir, 'darwin').keybindings).toBe('{"tabs.new":"Ctrl+T"}\n')
    expect(readSyncedFiles(dir, 'win32').keybindings).toBeNull()
  })

  it('preserves local keybindings.json on Windows when applying a macOS sync snapshot', () => {
    const dir = makeTempDir()
    const localShortcuts = '{"tabs.new":"Ctrl+N"}\n'
    fs.writeFileSync(path.join(dir, 'keybindings.json'), localShortcuts, 'utf8')

    const data = {
      profiles: { profiles: [] },
      tabs: { tabs: {} },
      spaces: { spaces: [], folders: [], placements: {}, activeSpaceId: '', activeTabIdBySpace: {} },
      themes: { mode: 'system', lightId: 'system', darkId: 'system' },
      panel: { url: '', profileId: null, width: 320, open: false },
      settings: {
        language: 'system',
      searchEngine: 'google',
        customSearchUrl: '',
        downloadDir: '',
        downloadPrompt: 'confirm',
        sidebarWidth: 268,
        sidebarVisible: true,
        suggestionsEnabled: true,
        statisticsEnabled: true,
        historyEnabled: true,
      linkPreviewAuto: true
      }
    } as unknown as RemoteSliceData

    const envelope: SyncEnvelope = {
      format: 'pola-sync',
      formatVersion: 1,
      generatedAt: '2026-12-20T00:00:00.000Z',
      deviceId: 'mac-1',
      deviceName: 'MacBook',
      appVersion: '1.0.3',
      contentHash: 'hash',
      slices: {},
      files: { themes: {}, keybindings: '{"tabs.new":"Cmd+T"}\n' }
    }

    stagePending(dir, {
      envelope,
      repaired: data,
      files: envelope.files,
      registrations: minimalRegistrations(),
      remoteModifiedAt: 1000,
      remoteHash: 'hash'
    })

    const result = applyPending(dir, minimalRegistrations(), 'win32')
    expect(result.status).toBe('applied')
    expect(fs.readFileSync(path.join(dir, 'keybindings.json'), 'utf8')).toBe(localShortcuts)
  })

  it('uses platform-appropriate sync copy and fallback device name', () => {
    expect(sanitizeDeviceName('   ', 'win32')).toBe('This PC')
    const winTexts = syncTextsFor('win32')
    expect(winTexts.hint).toContain('this PC')
    expect(winTexts.hint).toContain('across your devices')
    expect(winTexts.hint).not.toContain('Mac')
    expect(winTexts.downloadConfirm.title).toContain('this PC')
    expect(winTexts.hint).toContain('encrypted')
    expect(winTexts.legacyConfirm.detail).toContain('this PC')
  })
})
