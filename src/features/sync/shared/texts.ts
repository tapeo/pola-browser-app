import { platformCopy, type PolaPlatform } from '@/shared/common/platform'
import { syncsKeybindingsFile } from './scope'

export interface SyncTexts {
  title: string
  hint: string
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

export function syncTextsFor(platform: PolaPlatform = 'darwin'): SyncTexts {
  const device = platformCopy(platform).deviceNoun
  const withShortcuts = syncsKeybindingsFile(platform)
  const syncedItems = withShortcuts
    ? 'spaces, tabs, profiles, themes and shortcuts'
    : 'spaces, tabs, profiles and themes'
  const localItems = withShortcuts
    ? 'Cookies, sign-ins, extensions and downloads'
    : 'Cookies, sign-ins, extensions, shortcuts and downloads'
  const downloadLocalItems = withShortcuts
    ? 'Cookies, extensions and downloads'
    : 'Cookies, extensions, shortcuts and downloads'
  const devicesPlural = platform === 'darwin' ? 'Macs' : 'devices'
  const otherDevices = platform === 'darwin' ? 'Other Macs' : 'Other devices'

  return {
    title: 'Cloud sync',
    hint:
      `Sync your ${syncedItems} across your ${devicesPlural} using your own Google Drive. ` +
      `The file is encrypted with your passphrase, so Google Drive cannot read it. ${localItems} stay on ${device}.`,
    notConfigured: 'Google sign-in is not set up in this build.',
    passphraseTitle: 'Encryption passphrase',
    passphraseMissingHint:
      `Set a passphrase to encrypt the Drive copy before turning on cloud sync. ` +
      `Enter the same passphrase on each of your ${devicesPlural}.`,
    passphraseReadyHint:
      `The Drive copy is encrypted with your passphrase. The passphrase is saved on ${device}.`,
    passphraseLabel: 'Passphrase',
    passphraseConfirmLabel: 'Confirm passphrase',
    passphraseSet: 'Set passphrase',
    passphraseChange: 'Change passphrase',
    passphraseNewLabel: 'New passphrase',
    passphraseNewConfirmLabel: 'Confirm new passphrase',
    passphraseForget: 'Forget passphrase on this device',
    legacyBanner: 'The Drive copy is not encrypted yet. Sync will replace it with an encrypted copy.',
    legacyConflictDetail: 'The Drive copy is not encrypted yet.',
    legacyConfirm: {
      title: 'Encrypt the Drive copy?',
      message: 'Encrypt the Drive copy?',
      detail:
        `The copy in Google Drive comes from an older version of Pola and is not encrypted. ` +
        `Pola will replace it with an encrypted copy. Nothing on ${device} is changed.`,
      cancel: 'Cancel',
      confirm: 'Continue'
    },
    signIn: 'Sign in with Google',
    signOut: 'Sign out',
    enable: 'Enable cloud sync',
    syncNow: 'Sync now',
    syncing: 'Syncing…',
    upload: 'Upload to Drive',
    download: 'Download from Drive',
    neverSynced: 'Never synced',
    lastSyncPrefix: 'Last sync:',
    conflictBanner: 'Google Drive has newer data',
    restartBanner: 'Restarting Pola to apply the Drive copy…',
    uploadConfirm: {
      title: 'Replace the Drive copy?',
      message: 'Replace the Drive copy?',
      detail:
        `This uploads ${device}'s data to Google Drive and replaces the copy there. ` +
        `${otherDevices} will receive it on their next sync.`,
      cancel: 'Cancel',
      confirm: 'Upload'
    },
    downloadConfirm: {
      title: `Replace ${device}’s data?`,
      message: `Replace ${device}’s data?`,
      detail:
        `This downloads the Drive copy, replaces ${device}’s ${syncedItems}, ` +
        `and restarts Pola. ${downloadLocalItems} stay.`,
      cancel: 'Cancel',
      confirm: 'Download and restart'
    },
    conflict: {
      title: 'Sync conflict',
      message: 'Google Drive has newer data',
      local: 'Use This Computer',
      remote: 'Use Remote',
      cancel: 'Cancel'
    },
    signOutConfirm: {
      title: 'Sign out of Google?',
      message: 'Sign out of Google?',
      detail: `Pola stops syncing on ${device} and forgets the sign-in. The copy in Drive stays.`,
      cancel: 'Cancel',
      confirm: 'Sign out'
    },
    errors: {
      notSignedIn: 'Sign in to Google Drive to sync.',
      newerVersion: 'File created by a newer version of Pola.',
      unreadable: `The file in Google Drive could not be read. Nothing on ${device} was changed.`,
      noProfiles: 'The Drive copy has no profiles.',
      expired: 'Google sign-in expired. Sign in again.',
      noRemote: `There is no Drive copy yet. Upload ${device}’s data first.`,
      network: 'Could not reach Google Drive. Check your connection and try again.',
      passphraseRequired: 'Set an encryption passphrase to sync with Google Drive.',
      wrongPassphrase: `The passphrase is not correct for the Drive copy. Nothing on ${device} was changed.`,
      passphraseMismatch: 'The two passphrases do not match.',
      passphraseTooShort: 'Use at least 8 characters for the passphrase.',
      passphraseAlreadySet: 'A passphrase is already set on this device.',
      syncBusy: 'Wait for the current sync to finish and try again.'
    }
  }
}

export const SYNC_TEXTS: SyncTexts = syncTextsFor('darwin')
