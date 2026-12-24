import { describe, expect, it } from 'vitest'
import { loginOutcome, type LoginCheck, type LoginOutcome } from './login-outcome'

const LOGIN = 'https://example.com/login'
const HOME = 'https://example.com/home'
const ELSEWHERE = 'https://other.test/home'

function outcome(
  url: string,
  fields: 'password' | 'username' | 'none',
  flags: Partial<LoginCheck> = {},
  requested = false
): LoginOutcome {
  return loginOutcome({
    attemptUrl: LOGIN,
    info: { url, hasPasswordField: fields === 'password', hasUsernameField: fields === 'username', requested },
    weak: false,
    waited: false,
    fullLoad: false,
    confirmed: false,
    ...flags
  })
}

describe('loginOutcome', () => {
  it('trusts only a strong attempt that reaches another site', () => {
    expect(outcome(ELSEWHERE, 'none')).toBe('success')
    expect(outcome(ELSEWHERE, 'none', { weak: true })).toBe('discard')
  })

  it('waits while a password field is shown', () => {
    expect(outcome(LOGIN, 'password')).toBe('wait')
    expect(outcome(HOME, 'password')).toBe('wait')
    expect(outcome(HOME, 'password', { fullLoad: true })).toBe('discard')
  })

  it('reads a username field left behind as a refusal', () => {
    expect(outcome(HOME, 'username', { weak: true })).toBe('discard')
    expect(outcome(LOGIN, 'username', { waited: true })).toBe('discard')
    expect(outcome(LOGIN, 'username')).toBe('confirm')
    expect(outcome(HOME, 'username')).toBe('success')
  })

  it('accepts a form left behind by a new page', () => {
    expect(outcome(HOME, 'none', { weak: true })).toBe('success')
    expect(outcome(LOGIN, 'none', { weak: true, fullLoad: true })).toBe('success')
  })

  it('confirms twice when the form disappears in place', () => {
    expect(outcome(LOGIN, 'none')).toBe('confirm')
    expect(outcome(LOGIN, 'none', { confirmed: true })).toBe('success')
  })

  it('needs a request behind a weak attempt that stays in place', () => {
    expect(outcome(LOGIN, 'none', { weak: true, confirmed: true })).toBe('wait')
    expect(outcome(LOGIN, 'none', { weak: true }, true)).toBe('confirm')
    expect(outcome(LOGIN, 'none', { weak: true, confirmed: true }, true)).toBe('success')
  })
})
