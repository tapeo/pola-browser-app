import { describe, expect, it } from 'vitest'
import { passwordToSave } from './password-choice'

function field(value: string, autocomplete = ''): { value: string; autocomplete: string } {
  return { value, autocomplete }
}

describe('passwordToSave', () => {
  it('returns nothing when every field is empty', () => {
    expect(passwordToSave([field('')])).toBeNull()
  })

  it('takes the new password over the current one', () => {
    expect(passwordToSave([field('old'), field('new', 'new-password'), field('other')])?.value).toBe('new')
  })

  it('takes the last filled field without a hint', () => {
    expect(passwordToSave([field('old'), field('new'), field('')])?.value).toBe('new')
  })
})
