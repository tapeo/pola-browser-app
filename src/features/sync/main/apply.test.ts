import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import type { SliceRegistration } from '@/shared/main/store'
import { SYNCED_SLICES } from '../shared/scope'
import type { RemoteSliceData, SyncEnvelope } from '../shared/types'
import { applyPending, PENDING_FILE, PRE_SYNC_BACKUP, PRE_SYNC_THEMES_DIR, stagePending } from './apply'

function tempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pola-sync-apply-'))
}

function registrations(overrides: Partial<Record<string, Partial<SliceRegistration>>> = {}): SliceRegistration[] {
  return SYNCED_SLICES.map((name) => ({ name, version: 1, schema: z.any(), ...overrides[name] }))
}

function repairedData(): RemoteSliceData {
  return {
    profiles: { profiles: [{ id: 'p1', name: 'Personal', emoji: '🐸', color: 'blue', createdAt: 1 }] },
    tabs: { tabs: {} },
    spaces: {
      spaces: [{ id: 's1', name: 'Home', emoji: '🏠', defaultProfileId: 'p1' }],
      folders: [],
      placements: {},
      activeSpaceId: 's1',
      activeTabIdBySpace: {}
    },
    themes: { mode: 'dark', lightId: 'mine', darkId: 'mine' },
    panel: { url: '', profileId: 'p1', width: 400, open: false },
    settings: {
      language: 'system',
      searchEngine: 'duckduckgo',
      customSearchUrl: '',
      downloadDir: '/Users/me/Downloads',
      downloadPrompt: 'never',
      sidebarWidth: 268,
      sidebarVisible: true,
      suggestionsEnabled: true,
      statisticsEnabled: true,
      historyEnabled: true,
    }
  }
}

const envelope: SyncEnvelope = {
  format: 'pola-sync',
  formatVersion: 1,
  generatedAt: '2026-12-17T00:00:00.000Z',
  deviceId: 'device',
  deviceName: 'Other Mac',
  appVersion: '0.1.0',
  contentHash: 'hash',
  slices: {},
  files: { themes: { 'mine.json': '{"name":"Mine"}' }, keybindings: '{"tabs.reload":["Cmd+K"]}' }
}

describe('sync apply', () => {
  it('stages and applies a Drive copy with backup and synced files', () => {
    const dir = tempDir()
    const oldState = JSON.stringify({ version: 1, slices: { settings: { v: 4, data: { searchEngine: 'google' } } } })
    fs.writeFileSync(path.join(dir, 'state.json'), oldState)
    const regs = registrations()
    stagePending(dir, {
      envelope,
      repaired: repairedData(),
      files: envelope.files,
      registrations: regs,
      remoteModifiedAt: 5000,
      remoteHash: 'hash'
    })
    expect(fs.existsSync(path.join(dir, PENDING_FILE))).toBe(true)

    const result = applyPending(dir, regs)
    expect(result).toEqual({ status: 'applied', remoteModifiedAt: 5000, remoteHash: 'hash' })
    expect(fs.existsSync(path.join(dir, PENDING_FILE))).toBe(false)
    expect(fs.readFileSync(path.join(dir, PRE_SYNC_BACKUP), 'utf8')).toBe(oldState)
    const state = JSON.parse(fs.readFileSync(path.join(dir, 'state.json'), 'utf8')) as {
      slices: Record<string, { v: number; data: unknown }>
    }
    expect(Object.keys(state.slices).sort()).toEqual([...SYNCED_SLICES].sort())
    expect((state.slices.settings.data as { downloadDir: string }).downloadDir).toBe('/Users/me/Downloads')
    expect(fs.readFileSync(path.join(dir, 'themes', 'mine.json'), 'utf8')).toBe('{"name":"Mine"}')
    expect(fs.readFileSync(path.join(dir, 'keybindings.json'), 'utf8')).toBe('{"tabs.reload":["Cmd+K"]}')
  })

  it('sets aside the local themes that the Drive copy does not have', () => {
    const dir = tempDir()
    fs.mkdirSync(path.join(dir, 'themes'))
    fs.writeFileSync(path.join(dir, 'themes', 'removed.json'), '{"name":"Removed"}')
    fs.writeFileSync(path.join(dir, 'themes', 'broken.json'), '{ not json')
    const regs = registrations()
    stagePending(dir, { envelope, repaired: repairedData(), files: envelope.files, registrations: regs, remoteModifiedAt: 1, remoteHash: 'hash' })
    expect(applyPending(dir, regs).status).toBe('applied')
    expect(fs.readdirSync(path.join(dir, 'themes')).sort()).toEqual(['broken.json', 'mine.json'])
    expect(fs.readFileSync(path.join(dir, PRE_SYNC_THEMES_DIR, 'removed.json'), 'utf8')).toBe('{"name":"Removed"}')
  })

  it('does nothing without a pending file', () => {
    expect(applyPending(tempDir(), registrations())).toEqual({ status: 'none' })
  })

  it('leaves local state untouched when the pending copy is corrupt', () => {
    const dir = tempDir()
    const oldState = '{"version":1,"slices":{}}'
    fs.writeFileSync(path.join(dir, 'state.json'), oldState)
    fs.writeFileSync(path.join(dir, PENDING_FILE), '{rotten')
    const result = applyPending(dir, registrations())
    expect(result.status).toBe('error')
    expect(fs.readFileSync(path.join(dir, 'state.json'), 'utf8')).toBe(oldState)
    expect(fs.existsSync(path.join(dir, PENDING_FILE))).toBe(false)
  })

  it('refuses a pending copy with a newer slice version or missing slice', () => {
    const dir = tempDir()
    const oldState = '{"version":1,"slices":{}}'
    fs.writeFileSync(path.join(dir, 'state.json'), oldState)
    const regs = registrations()
    stagePending(dir, {
      envelope,
      repaired: repairedData(),
      files: envelope.files,
      registrations: regs,
      remoteModifiedAt: 5000,
      remoteHash: 'hash'
    })
    const pending = JSON.parse(fs.readFileSync(path.join(dir, PENDING_FILE), 'utf8')) as {
      slices: Record<string, { v: number; data: unknown }>
    }
    pending.slices.tabs = { v: 9, data: { tabs: {} } }
    fs.writeFileSync(path.join(dir, PENDING_FILE), JSON.stringify(pending))
    const newer = applyPending(dir, regs)
    expect(newer).toEqual({ status: 'error', message: expect.stringContaining('newer version') })
    expect(fs.existsSync(path.join(dir, PENDING_FILE))).toBe(false)
    expect(fs.readFileSync(path.join(dir, 'state.json'), 'utf8')).toBe(oldState)

    stagePending(dir, {
      envelope,
      repaired: repairedData(),
      files: envelope.files,
      registrations: regs,
      remoteModifiedAt: 5000,
      remoteHash: 'hash'
    })
    const pendingAgain = JSON.parse(fs.readFileSync(path.join(dir, PENDING_FILE), 'utf8')) as {
      slices: Record<string, { v: number; data: unknown }>
    }
    delete pendingAgain.slices.panel
    fs.writeFileSync(path.join(dir, PENDING_FILE), JSON.stringify(pendingAgain))
    const missing = applyPending(dir, regs)
    expect(missing.status).toBe('error')
    expect(fs.readFileSync(path.join(dir, 'state.json'), 'utf8')).toBe(oldState)
  })

  it('applies migrations on stage files written by older slices', () => {
    const dir = tempDir()
    const regs = registrations({
      themes: {
        version: 2,
        schema: z.object({ mode: z.string(), lightId: z.string(), darkId: z.string() }),
        migrate: () => ({ mode: 'system', lightId: 'system', darkId: 'system' })
      }
    })
    const slices: Record<string, { v: number; data: unknown }> = {}
    for (const name of SYNCED_SLICES) {
      slices[name] = {
        v: 1,
        data: name === 'themes' ? { mode: 'system' } : (repairedData() as unknown as Record<string, unknown>)[name]
      }
    }
    fs.writeFileSync(
      path.join(dir, PENDING_FILE),
      JSON.stringify({
        version: 1,
        slices,
        files: { themes: {}, keybindings: null },
        remoteModifiedAt: null,
        remoteHash: null
      })
    )
    const result = applyPending(dir, regs)
    expect(result.status).toBe('applied')
    const state = JSON.parse(fs.readFileSync(path.join(dir, 'state.json'), 'utf8')) as {
      slices: { themes: { v: number; data: { lightId: string } } }
    }
    expect(state.slices.themes.v).toBe(2)
    expect(state.slices.themes.data.lightId).toBe('system')
  })
})
