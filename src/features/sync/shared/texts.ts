export const SYNC_TEXTS = {
  title: 'Cloud sync',
  hint:
    'Sync your spaces, tabs, profiles, themes and shortcuts across your Macs using your own Google Drive. ' +
    'The file is stored unencrypted in your Google Drive account. Cookies, sign-ins, extensions and downloads stay on this Mac.',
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
      "This uploads this Mac's data to Google Drive and replaces the copy there. " +
      'Other Macs will receive it on their next sync.',
    cancel: 'Cancel',
    confirm: 'Upload'
  },
  downloadConfirm: {
    title: 'Replace this Mac’s data?',
    message: 'Replace this Mac’s data?',
    detail:
      'This downloads the Drive copy, replaces this Mac’s spaces, tabs, profiles, themes and shortcuts, ' +
      'and restarts Pola. Cookies, extensions and downloads stay.',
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
    detail: 'Pola stops syncing on this Mac and forgets the sign-in. The copy in Drive stays.',
    cancel: 'Cancel',
    confirm: 'Sign out'
  },
  errors: {
    notSignedIn: 'Sign in to Google Drive to sync.',
    newerVersion: 'File created by a newer version of Pola.',
    unreadable: 'The file in Google Drive could not be read. Nothing on this Mac was changed.',
    noProfiles: 'The Drive copy has no profiles.',
    expired: 'Google sign-in expired. Sign in again.',
    noRemote: 'There is no Drive copy yet. Upload this Mac’s data first.',
    network: 'Could not reach Google Drive. Check your connection and try again.'
  }
} as const
