import { platformCopy, type PolaPlatform } from '@/shared/common/platform'
import { translate, type Locale } from '@/shared/common/i18n'
import { syncsKeybindingsFile } from './scope'

export interface SyncTexts {
  title: string
  hint: string
  notConfigured: string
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
    noRemote: string
    network: string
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
    hint: tr('Sync your {items} across your {devices} using your own Google Drive. The file is stored unencrypted in your Google Drive account. {local} stay on {device}.', {
      items: syncedItems,
      devices: devicesPlural,
      local: localItems,
      device
    }),
    notConfigured: tr('Google sign-in is not set up in this build.'),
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
      noRemote: tr('There is no Drive copy yet. Upload {device}’s data first.', { device }),
      network: tr('Could not reach Google Drive. Check your connection and try again.')
    }
  }
}

export const SYNC_TEXTS: SyncTexts = syncTextsFor('darwin')
