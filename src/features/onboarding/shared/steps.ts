import type { OnboardingStep } from './types'

export const WELCOME_STEP_COUNT = 4

export const ONBOARDING_STEPS: readonly OnboardingStep[] = [
  {
    id: 'import',
    title: 'Welcome to Pola',
    body: 'Bring over the spaces, tabs and bookmarks you already use. Nothing in your other browser is changed, and tabs load only when you open them.',
    note: 'Pola imports from Zen Browser, Arc, Chrome and Safari. You can import later in Settings › Import.'
  },
  {
    id: 'theme',
    title: 'Pick a theme',
    body: "Your choice applies right away. Themes with light and dark versions follow your Mac's appearance.",
    note: 'More themes and options are in Settings › Appearance.'
  },
  {
    id: 'extensions',
    title: 'Add extensions',
    body: 'Block ads, skip cookie banners and more. Nothing is added until you choose it.',
    note: 'Extensions come from the Chrome Web Store and are turned on in every profile. You can manage them in Settings › Extensions.'
  },
  {
    id: 'default-browser',
    title: 'Make Pola your default browser',
    body: 'Links you open in Mail, Messages and other apps will open in Pola. You can change this later in Settings › General.',
    note: 'Time and visits per site are kept only on this Mac. You can see them or turn them off in Settings › Statistics.'
  }
]
