import { platformCopy, type PolaPlatform } from '@/shared/common/platform'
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
      `The file is stored unencrypted in your Google Drive account. ${localItems} stay on ${device}.`,
    notConfigured: 'Google sign-in is not set up in this build.',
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
      network: 'Could not reach Google Drive. Check your connection and try again.'
    }
  }
}

export const SYNC_TEXTS: SyncTexts = syncTextsFor('darwin')
