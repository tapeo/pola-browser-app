import { commonMessages } from './catalog-common'
import { downloadsMessages } from './catalog-downloads'
import { settingsMessages } from './catalog-settings'
import { spacesMessages } from './catalog-spaces'
import { importsMessages } from './catalog-imports'
import { onboardingMessages } from './catalog-onboarding'
import { themesMessages } from './catalog-themes'
import { servicesMessages } from './catalog-services'
import { mainMessages } from './catalog-main'
import { drmMessages } from './catalog-drm'
import { permissionsMessages } from './catalog-permissions'
import { passwordsMessages } from './catalog-passwords'
import { notificationsMessages } from './catalog-notifications'
import { readerMessages } from './catalog-reader'

export const MESSAGES = {
  ...commonMessages,
  ...downloadsMessages,
  ...settingsMessages,
  ...spacesMessages,
  ...importsMessages,
  ...onboardingMessages,
  ...themesMessages,
  ...servicesMessages,
  ...mainMessages,
  ...drmMessages,
  ...permissionsMessages,
  ...passwordsMessages,
  ...notificationsMessages,
  ...readerMessages
}
