import { platformCopy, type PolaPlatform } from '@/shared/common/platform'
import { translate, type Locale } from '@/shared/common/i18n'
import { syncsKeybindingsFile } from './scope'

export interface SyncTexts {
  title: string
  hint: string
  insecureStorageHint: string
  notConfigured: string
  passphraseTitle: string
  passphraseMissingHint: string
  passphraseReadyHint: string
  passphraseLabel: string
  passphraseConfirmLabel: string
  passphraseSet: string
  passphraseChange: string
  passphraseNewLabel: string
  passphraseNewConfirmLabel: string
  passphraseForget: string
  legacyBanner: string
  legacyConflictDetail: string
  legacyConfirm: {
    title: string
    message: string
    detail: string
    cancel: string
    confirm: string
  }
  signIn: string
  signOut: string
  enable: string
  syncNow: string
  syncing: string
  upload: string
  download: string
  neverSynced: string
  lastSyncPrefix: string
  conflictBanner: string
  restartBanner: string
  uploadConfirm: {
    title: string
    message: string
    detail: string
    cancel: string
    confirm: string
  }
  downloadConfirm: {
    title: string
    message: string
    detail: string
    cancel: string
    confirm: string
  }
  conflict: {
    title: string
    message: string
    local: string
    remote: string
    cancel: string
  }
  signOutConfirm: {
    title: string
    message: string
    detail: string
    cancel: string
    confirm: string
  }
  errors: {
    notSignedIn: string
    newerVersion: string
    unreadable: string
    noProfiles: string
    expired: string
    authUnavailable: string
    noRemote: string
    network: string
    passphraseRequired: string
    wrongPassphrase: string
    passphraseMismatch: string
    passphraseTooShort: string
    passphraseAlreadySet: string
    syncBusy: string
  }
}

export function syncTextsFor(platform: PolaPlatform = 'darwin', locale: Locale = 'en'): SyncTexts {
  const tr = (key: string, params?: Record<string, string | number>): string => translate(locale, key, params)
  const device = platformCopy(platform, locale).deviceNoun
  const withShortcuts = syncsKeybindingsFile(platform)
  const syncedItems = withShortcuts ? tr('spaces, tabs, profiles, themes and shortcuts') : tr('spaces, tabs, profiles and themes')
  const localItems = withShortcuts ? tr('Cookies, sign-ins, extensions and downloads') : tr('Cookies, sign-ins, extensions, shortcuts and downloads')
  const downloadLocalItems = withShortcuts ? tr('Cookies, extensions and downloads') : tr('Cookies, extensions, shortcuts and downloads')
  const devicesPlural = platform === 'darwin' ? tr('Macs') : tr('devices')
  const otherDevices = platform === 'darwin' ? tr('Other Macs') : tr('Other devices')

  return {
    title: tr('Cloud sync'),
    hint: tr('Sync your {items} across your {devices} using your own Google Drive. The file is encrypted with your passphrase, so Google Drive cannot read it. {local} stay on {device}.', {
      items: syncedItems,
      devices: devicesPlural,
      local: localItems,
      device
    }),
    insecureStorageHint: tr('No keyring is available on this computer, so Pola will not save your Google sign-in. You will sign in again after each restart.'),
    notConfigured: tr('Google sign-in is not set up in this build.'),
    passphraseTitle: tr('Encryption passphrase'),
    passphraseMissingHint: tr('Set a passphrase to encrypt the Drive copy before turning on cloud sync. Enter the same passphrase on each of your {devices}.', {
      devices: devicesPlural
    }),
    passphraseReadyHint: tr('The Drive copy is encrypted with your passphrase. The passphrase is saved on {device}.', { device }),
    passphraseLabel: tr('Passphrase'),
    passphraseConfirmLabel: tr('Confirm passphrase'),
    passphraseSet: tr('Set passphrase'),
    passphraseChange: tr('Change passphrase'),
    passphraseNewLabel: tr('New passphrase'),
    passphraseNewConfirmLabel: tr('Confirm new passphrase'),
    passphraseForget: tr('Forget passphrase on this device'),
    legacyBanner: tr('The Drive copy is not encrypted yet. Sync will replace it with an encrypted copy.'),
    legacyConflictDetail: tr('The Drive copy is not encrypted yet.'),
    legacyConfirm: {
      title: tr('Encrypt the Drive copy?'),
      message: tr('Encrypt the Drive copy?'),
      detail: tr('The copy in Google Drive comes from an older version of Pola and is not encrypted. Pola will replace it with an encrypted copy. Nothing on {device} is changed.', { device }),
      cancel: tr('Cancel'),
      confirm: tr('Continue')
    },
    signIn: tr('Sign in with Google'),
    signOut: tr('Sign out'),
    enable: tr('Enable cloud sync'),
    syncNow: tr('Sync now'),
    syncing: tr('Syncing…'),
    upload: tr('Upload to Drive'),
    download: tr('Download from Drive'),
    neverSynced: tr('Never synced'),
    lastSyncPrefix: tr('Last sync:'),
    conflictBanner: tr('Google Drive has newer data'),
    restartBanner: tr('Restarting Pola to apply the Drive copy…'),
    uploadConfirm: {
      title: tr('Replace the Drive copy?'),
      message: tr('Replace the Drive copy?'),
      detail: tr("This uploads {device}'s data to Google Drive and replaces the copy there. {others} will receive it on their next sync.", {
        device,
        others: otherDevices
      }),
      cancel: tr('Cancel'),
      confirm: tr('Upload')
    },
    downloadConfirm: {
      title: tr('Replace {device}’s data?', { device }),
      message: tr('Replace {device}’s data?', { device }),
      detail: tr('This downloads the Drive copy, replaces {device}’s {items}, and restarts Pola. {local} stay.', {
        device,
        items: syncedItems,
        local: downloadLocalItems
      }),
      cancel: tr('Cancel'),
      confirm: tr('Download and restart')
    },
    conflict: {
      title: tr('Sync conflict'),
      message: tr('Google Drive has newer data'),
      local: tr('Use This Computer'),
      remote: tr('Use Remote'),
      cancel: tr('Cancel')
    },
    signOutConfirm: {
      title: tr('Sign out of Google?'),
      message: tr('Sign out of Google?'),
      detail: tr('Pola stops syncing on {device} and forgets the sign-in. The copy in Drive stays.', { device }),
      cancel: tr('Cancel'),
      confirm: tr('Sign out')
    },
    errors: {
      notSignedIn: tr('Sign in to Google Drive to sync.'),
      newerVersion: tr('File created by a newer version of Pola.'),
      unreadable: tr('The file in Google Drive could not be read. Nothing on {device} was changed.', { device }),
      noProfiles: tr('The Drive copy has no profiles.'),
      expired: tr('Google sign-in expired. Sign in again.'),
      authUnavailable: tr('The Google sign-in service is not available right now. Try again in a few minutes.'),
      noRemote: tr('There is no Drive copy yet. Upload {device}’s data first.', { device }),
      network: tr('Could not reach Google Drive. Check your connection and try again.'),
      passphraseRequired: tr('Set an encryption passphrase to sync with Google Drive.'),
      wrongPassphrase: tr('The passphrase is not correct for the Drive copy. Nothing on {device} was changed.', { device }),
      passphraseMismatch: tr('The two passphrases do not match.'),
      passphraseTooShort: tr('Use at least 8 characters for the passphrase.'),
      passphraseAlreadySet: tr('A passphrase is already set on this device.'),
      syncBusy: tr('Wait for the current sync to finish and try again.')
    }
  }
}

