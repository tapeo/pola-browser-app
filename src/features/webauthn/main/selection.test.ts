import { describe, expect, it } from 'vitest'
import { accountViews, validSelection } from './selection'

describe('accountViews', () => {
  it('keeps accounts with a credential id and fills missing labels', () => {
    const views = accountViews([{ credentialId: 'abc' }, { credentialId: 'def', displayName: 'Ada', name: 'ada@example.com' }])
    expect(views).toEqual([
      { credentialId: 'abc', displayName: '', name: '' },
      { credentialId: 'def', displayName: 'Ada', name: 'ada@example.com' }
    ])
  })

  it('skips accounts without a credential id', () => {
    expect(accountViews([{ credentialId: '' }, { credentialId: null }, { credentialId: 'abc' }])).toEqual([
      { credentialId: 'abc', displayName: '', name: '' }
    ])
  })
})

describe('validSelection', () => {
  const accounts = [{ credentialId: 'abc', displayName: '', name: '' }]

  it('accepts a known credential id', () => {
    expect(validSelection(accounts, 'abc')).toBe('abc')
  })

  it('cancels unknown, empty or null selections', () => {
    expect(validSelection(accounts, 'other')).toBeNull()
    expect(validSelection(accounts, '')).toBeNull()
    expect(validSelection(accounts, null)).toBeNull()
  })
})
