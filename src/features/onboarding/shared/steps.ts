import { platformCapabilities, platformCopy, type PolaPlatform } from '@/shared/common/platform'
import { translate, type Locale } from '@/shared/common/i18n'
import type { OnboardingStep } from './types'

export const WELCOME_STEP_COUNT = 5

export function onboardingStepsFor(platform: PolaPlatform = 'darwin', locale: Locale = 'en'): readonly OnboardingStep[] {
  const copy = platformCopy(platform, locale)
  const caps = platformCapabilities(platform)
  let importBrowsers = translate(locale, 'Zen Browser and Chrome')
  if (caps.supportsSafariImport) {
    importBrowsers = translate(locale, 'Zen Browser, Arc, Chrome and Safari')
  } else if (caps.supportsArcImport) {
    importBrowsers = translate(locale, 'Zen Browser, Arc and Chrome')
  }
  const themeAppearance =
    platform === 'darwin'
      ? translate(locale, "your Mac's appearance")
      : translate(locale, '{os} appearance', { os: copy.osName })
  const exampleApps = platform === 'darwin'
    ? translate(locale, 'Mail, Messages and other apps')
    : translate(locale, 'email, chat and other apps')

  return [
    {
      id: 'import',
      title: translate(locale, 'Welcome to Pola'),
      body: translate(locale, 'Bring over the spaces, tabs and bookmarks you already use. Nothing in your other browser is changed, and tabs load only when you open them.'),
      note: translate(locale, 'Pola imports from {browsers}. You can import later in Settings › Import.', { browsers: importBrowsers })
    },
    {
      id: 'tab-layout',
      title: translate(locale, 'Choose the tab style'),
      body: translate(locale, 'Tabs can sit in the sidebar or in a bar at the top of the window, like Chrome. You can change this later in Settings › Appearance.'),
      note: translate(locale, 'The sidebar keeps pinned tabs and folders down the side. The top bar keeps them across the top.')
    },
    {
      id: 'theme',
      title: translate(locale, 'Pick a theme'),
      body: translate(locale, 'Your choice applies right away. Themes with light and dark versions follow {appearance}.', { appearance: themeAppearance }),
      note: translate(locale, 'More themes and options are in Settings › Appearance.')
    },
    {
      id: 'extensions',
      title: translate(locale, 'Add extensions'),
      body: translate(locale, 'Block ads, skip cookie banners and more. Nothing is added until you choose it.'),
      note: translate(locale, 'Extensions come from the Chrome Web Store and are turned on in every profile. You can manage them in Settings › Extensions.')
    },
    {
      id: 'default-browser',
      title: translate(locale, 'Make Pola your default browser'),
      body: translate(locale, 'Links you open in {apps} will open in Pola. You can change this later in Settings › General.', { apps: exampleApps }),
      note: translate(locale, 'Time and visits per site are kept only on {device}. You can see them or turn them off in Settings › Statistics.', { device: copy.deviceNoun })
    }
  ]
}

