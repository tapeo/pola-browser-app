import { describe, expect, it } from 'vitest'
import { RECOMMENDED_EXTENSIONS } from './recommendedExtensions'
import { WELCOME_STEP_COUNT, onboardingStepsFor } from './steps'

const ONBOARDING_STEPS = onboardingStepsFor('darwin')

const ALLOWED_CAPITALS = ['Pola', 'Zen', 'Safari', 'Settings', 'Mac']

describe('onboarding steps', () => {
  it('has five steps in order with unique ids', () => {
    expect(ONBOARDING_STEPS).toHaveLength(WELCOME_STEP_COUNT)
    expect(WELCOME_STEP_COUNT).toBe(5)
    expect(ONBOARDING_STEPS.map((step) => step.id)).toEqual(['import', 'tab-layout', 'theme', 'extensions', 'default-browser'])
    const ids = new Set(ONBOARDING_STEPS.map((step) => step.id))
    expect(ids.size).toBe(5)
  })

  it('uses no dashes in any string', () => {
    for (const step of ONBOARDING_STEPS) {
      const strings = [step.title, step.body]
      if (step.note) {
        strings.push(step.note)
      }
      for (const text of strings) {
        expect(text.includes('—')).toBe(false)
        expect(text.includes('–')).toBe(false)
      }
    }
  })

  it('keeps titles in sentence case', () => {
    for (const step of ONBOARDING_STEPS) {
      const words = step.title.split(' ')
      for (const word of words.slice(1)) {
        const first = word[0]
        if (ALLOWED_CAPITALS.includes(word)) {
          continue
        }
        expect(first).toBe(first.toLowerCase())
      }
    }
  })

  it('has a note on every step', () => {
    expect(ONBOARDING_STEPS[0].note).not.toBeNull()
    expect(ONBOARDING_STEPS[0].note).toContain('Arc')
    expect(ONBOARDING_STEPS[0].note).toContain('Chrome')
    expect(ONBOARDING_STEPS[1].note).not.toBeNull()
    expect(ONBOARDING_STEPS[2].note).not.toBeNull()
    expect(ONBOARDING_STEPS[3].note).not.toBeNull()
    expect(ONBOARDING_STEPS[4].note).toContain('Settings › Statistics')
  })

  it('offers recommended extensions with valid unique ids and clean copy', () => {
    expect(RECOMMENDED_EXTENSIONS).toHaveLength(5)
    const ids = new Set(RECOMMENDED_EXTENSIONS.map((extension) => extension.id))
    expect(ids.size).toBe(5)
    for (const extension of RECOMMENDED_EXTENSIONS) {
      expect(extension.id).toMatch(/^[a-p]{32}$/)
      expect(extension.name.includes('—')).toBe(false)
      expect(extension.name.includes('–')).toBe(false)
      expect(extension.description.includes('—')).toBe(false)
      expect(extension.description.includes('–')).toBe(false)
      expect(extension.description[0]).toBe(extension.description[0].toUpperCase())
    }
    expect(ids.has('ddkjiahejlhfcafbddmgiahcphecmpfh')).toBe(true)
    expect(ids.has('pejdijmoenmkgeppbflobdenhhabjlaj')).toBe(true)
    expect(ids.has('cjpalhdlnbpafiamejdnhcphjbkeiagm')).toBe(false)
  })

  it('adapts onboarding copy for Windows', () => {
    const winSteps = onboardingStepsFor('win32')
    expect(winSteps[0].note).not.toContain('Safari')
    expect(winSteps[0].note).toContain('Arc')
    expect(winSteps[2].body).toContain('Windows appearance')
    expect(winSteps[4].note).toContain('this PC')
  })

  it('omits Arc and Safari on Linux', () => {
    const linuxSteps = onboardingStepsFor('linux')
    expect(linuxSteps[0].note).toContain('Zen Browser and Chrome')
    expect(linuxSteps[0].note).not.toContain('Arc')
    expect(linuxSteps[0].note).not.toContain('Safari')
    expect(linuxSteps[2].body).toContain('Linux appearance')
    expect(linuxSteps[4].note).toContain('this computer')
  })
})
