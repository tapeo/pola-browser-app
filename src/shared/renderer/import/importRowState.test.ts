import { describe, expect, it } from 'vitest'

import { importRowState, type ImportRowInput } from './importRowState'

function input(overrides: Partial<ImportRowInput>): ImportRowInput {
  return { status: 'checking', hasCounts: false, imported: false, hasError: false, accessOpened: false, ...overrides }
}

describe('import row state', () => {
  it('starts by checking', () => {
    expect(importRowState(input({}))).toBe('checking')
  })

  it('never reports a scan outcome as a failed import', () => {
    expect(importRowState(input({ status: 'missing', hasError: true }))).toBe('missing')
    expect(importRowState(input({ status: 'denied', hasError: true }))).toBe('needs-access')
    expect(importRowState(input({ status: 'failed', hasError: true }))).toBe('unreadable')
  })

  it('moves to the access instructions once System Settings was opened', () => {
    expect(importRowState(input({ status: 'denied', hasError: true, accessOpened: true }))).toBe('access-opened')
  })

  it('reports a failed import only after the data was found', () => {
    expect(importRowState(input({ status: 'ready', hasCounts: true }))).toBe('ready')
    expect(importRowState(input({ status: 'ready', hasCounts: true, hasError: true }))).toBe('import-failed')
  })

  it('keeps the found data visible while another profile is checked', () => {
    expect(importRowState(input({ status: 'checking', hasCounts: true }))).toBe('ready')
  })

  it('prefers imported over everything else', () => {
    expect(importRowState(input({ status: 'ready', hasCounts: true, imported: true }))).toBe('imported')
  })
})
