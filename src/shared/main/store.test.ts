import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { Store } from '@/shared/main/store'

function tempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'pola-store-'))
}

describe('Store', () => {
  it('persists slices atomically and creates a backup', () => {
    const dir = tempDir()
    const store = new Store({ dir, saveDelayMs: 5 })
    const slice = store.register('counter', {
      version: 1,
      schema: z.object({ value: z.number() }),
      createDefault: () => ({ value: 1 })
    })
    store.load()
    slice.update((draft) => {
      draft.value = 2
    })
    store.flush()
    slice.update((draft) => {
      draft.value = 3
    })
    store.flush()
    expect(fs.existsSync(path.join(dir, 'state.json'))).toBe(true)
    expect(fs.existsSync(path.join(dir, 'state.bak.json'))).toBe(true)

    const reloaded = new Store({ dir })
    const handle = reloaded.register('counter', {
      version: 1,
      schema: z.object({ value: z.number() }),
      createDefault: () => ({ value: 1 })
    })
    reloaded.load()
    expect(handle.get().value).toBe(3)
  })


  it('projects ephemeral data out of persistence, sync reads and change notifications', () => {
    const dir = tempDir()
    const store = new Store({ dir, saveDelayMs: 5 })
    const slice = store.register('mixed', {
      version: 1,
      schema: z.object({ items: z.array(z.object({ id: z.string(), ephemeral: z.boolean() })) }),
      createDefault: () => ({ items: [] }),
      project: (data) => ({ items: data.items.filter((item) => !item.ephemeral) })
    })
    store.load()
    let changes = 0
    store.onChange((name) => {
      if (name === 'mixed') {
        changes += 1
      }
    })
    slice.update((draft) => {
      draft.items.push({ id: 'private', ephemeral: true })
    })
    expect(changes).toBe(0)
    expect(store.hasPendingSave()).toBe(false)
    expect(slice.get().items).toHaveLength(1)
    expect(store.readSlice('mixed')).toEqual({ version: 1, data: { items: [] } })
    slice.update((draft) => {
      draft.items.push({ id: 'normal', ephemeral: false })
    })
    expect(changes).toBe(1)
    expect(store.readSlice('mixed')).toEqual({ version: 1, data: { items: [{ id: 'normal', ephemeral: false }] } })
    store.flush()
    const reloaded = new Store({ dir })
    const handle = reloaded.register('mixed', {
      version: 1,
      schema: z.object({ items: z.array(z.object({ id: z.string(), ephemeral: z.boolean() })) }),
      createDefault: () => ({ items: [] })
    })
    reloaded.load()
    expect(handle.get().items).toEqual([{ id: 'normal', ephemeral: false }])
  })

  it('falls back to backup when state is corrupt', () => {
    const dir = tempDir()
    const store = new Store({ dir, saveDelayMs: 5 })
    const slice = store.register('counter', {
      version: 1,
      schema: z.object({ value: z.number() }),
      createDefault: () => ({ value: 1 })
    })
    store.load()
    slice.update((draft) => {
      draft.value = 5
    })
    store.flush()
    slice.update((draft) => {
      draft.value = 6
    })
    store.flush()
    fs.writeFileSync(path.join(dir, 'state.json'), '{ rotto', 'utf8')

    const reloaded = new Store({ dir })
    const handle = reloaded.register('counter', {
      version: 1,
      schema: z.object({ value: z.number() }),
      createDefault: () => ({ value: 1 })
    })
    reloaded.load()
    expect(handle.get().value).toBe(5)
  })

  it('migrates old slice versions', () => {
    const dir = tempDir()
    fs.writeFileSync(
      path.join(dir, 'state.json'),
      JSON.stringify({ version: 1, slices: { counter: { v: 1, data: { value: 9 } } } }),
      'utf8'
    )
    const store = new Store({ dir })
    const handle = store.register('counter', {
      version: 2,
      schema: z.object({ value: z.number() }),
      createDefault: () => ({ value: 1 }),
      migrate: (version, data) => {
        if (version === 1) {
          return { value: (data as { value: number }).value * 10 }
        }
        return data
      }
    })
    store.load()
    expect(handle.get().value).toBe(90)
  })

  it('marks a slice as restored when its data comes from state.json', () => {
    const dir = tempDir()
    fs.writeFileSync(
      path.join(dir, 'state.json'),
      JSON.stringify({ version: 1, slices: { counter: { v: 1, data: { value: 4 } } } }),
      'utf8'
    )
    const store = new Store({ dir })
    store.register('counter', {
      version: 1,
      schema: z.object({ value: z.number() }),
      createDefault: () => ({ value: 1 })
    })
    store.load()
    expect(store.isRestored('counter')).toBe(true)
  })

  it('does not mark a slice as restored when it falls back to defaults', () => {
    const dir = tempDir()
    const store = new Store({ dir })
    store.register('counter', {
      version: 1,
      schema: z.object({ value: z.number() }),
      createDefault: () => ({ value: 1 })
    })
    store.load()
    expect(store.isRestored('counter')).toBe(false)
  })

  it('marks a slice as restored when its data comes from the backup', () => {
    const dir = tempDir()
    const store = new Store({ dir, saveDelayMs: 5 })
    const slice = store.register('counter', {
      version: 1,
      schema: z.object({ value: z.number() }),
      createDefault: () => ({ value: 1 })
    })
    store.load()
    slice.update((draft) => {
      draft.value = 5
    })
    store.flush()
    slice.update((draft) => {
      draft.value = 6
    })
    store.flush()
    fs.writeFileSync(path.join(dir, 'state.json'), '{ rotto', 'utf8')

    const reloaded = new Store({ dir })
    reloaded.register('counter', {
      version: 1,
      schema: z.object({ value: z.number() }),
      createDefault: () => ({ value: 1 })
    })
    reloaded.load()
    expect(reloaded.isRestored('counter')).toBe(true)
  })

  it('does not mark a slice as restored when its data fails validation', () => {
    const dir = tempDir()
    fs.writeFileSync(
      path.join(dir, 'state.json'),
      JSON.stringify({ version: 1, slices: { counter: { v: 1, data: { value: 'nope' } } } }),
      'utf8'
    )
    const store = new Store({ dir })
    store.register('counter', {
      version: 1,
      schema: z.object({ value: z.number() }),
      createDefault: () => ({ value: 1 })
    })
    store.load()
    expect(store.isRestored('counter')).toBe(false)
  })

  it('lists registered slices and returns a cloned read slice', () => {
    const dir = tempDir()
    const store = new Store({ dir })
    const handle = store.register('counter', {
      version: 3,
      schema: z.object({ value: z.number() }),
      createDefault: () => ({ value: 7 })
    })
    store.load()
    const registrations = store.listSlices()
    expect(registrations.map((item) => [item.name, item.version])).toEqual([['counter', 3]])
    const read = store.readSlice('counter')
    expect(read).toEqual({ version: 3, data: { value: 7 } })
    ;(read?.data as { value: number }).value = 99
    expect(handle.get().value).toBe(7)
    expect(store.readSlice('missing')).toBeUndefined()
  })
})
