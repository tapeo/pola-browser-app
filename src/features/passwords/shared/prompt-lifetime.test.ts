import { describe, expect, it } from 'vitest'
import { PROMPT_SETTLE_MS, promptNavigation } from './prompt-lifetime'

const PROMPT = {
  loginUrl: 'https://accounts.example.com/login',
  landingUrl: 'https://app.test/home',
  shownAt: 1000
}

const EARLY = PROMPT.shownAt + PROMPT_SETTLE_MS - 1
const LATE = PROMPT.shownAt + PROMPT_SETTLE_MS

describe('promptNavigation', () => {
  it('keeps the prompt on internal pages', () => {
    expect(promptNavigation(PROMPT, 'pola-drm://warning/?url=x', LATE)).toBe('keep')
    expect(promptNavigation(PROMPT, 'about:blank', LATE)).toBe('keep')
  })

  it('keeps the prompt on the site of the sign-in or of the landing page', () => {
    expect(promptNavigation(PROMPT, 'https://www.example.com/', LATE)).toBe('keep')
    expect(promptNavigation(PROMPT, 'https://app.test/settings', LATE)).toBe('keep')
  })

  it('follows redirects to another site while the prompt is new', () => {
    expect(promptNavigation(PROMPT, 'https://elsewhere.test/', EARLY)).toBe('move')
  })

  it('closes the prompt when the user moves on to another site', () => {
    expect(promptNavigation(PROMPT, 'https://elsewhere.test/', LATE)).toBe('close')
  })
})
