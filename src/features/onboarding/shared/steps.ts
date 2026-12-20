import { platformCapabilities, platformCopy, type PolaPlatform } from '@/shared/common/platform'
import type { OnboardingStep } from './types'

export const WELCOME_STEP_COUNT = 4

export function onboardingStepsFor(platform: PolaPlatform = 'darwin'): readonly OnboardingStep[] {
  const copy = platformCopy(platform)
  const caps = platformCapabilities(platform)
  const importBrowsers = caps.supportsSafariImport
    ? 'Zen Browser, Arc, Chrome and Safari'
    : 'Zen Browser, Arc and Chrome'
  const themeAppearance =
    platform === 'darwin'
      ? "your Mac's appearance"
      : `${copy.osName} appearance`
  const exampleApps = platform === 'darwin' ? 'Mail, Messages and other apps' : 'email, chat and other apps'

  return [
    {
      id: 'import',
      title: 'Welcome to Pola',
      body: 'Bring over the spaces, tabs and bookmarks you already use. Nothing in your other browser is changed, and tabs load only when you open them.',
      note: `Pola imports from ${importBrowsers}. You can import later in Settings › Import.`
    },
    {
      id: 'theme',
      title: 'Pick a theme',
      body: `Your choice applies right away. Themes with light and dark versions follow ${themeAppearance}.`,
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
      body: `Links you open in ${exampleApps} will open in Pola. You can change this later in Settings › General.`,
      note: `Time and visits per site are kept only on ${copy.deviceNoun}. You can see them or turn them off in Settings › Statistics.`
    }
  ]
}

export const ONBOARDING_STEPS: readonly OnboardingStep[] = onboardingStepsFor('darwin')
