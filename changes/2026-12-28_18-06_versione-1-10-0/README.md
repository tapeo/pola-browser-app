## Change

Version 1.10.0 (build 1026) and its release notes: AppImage updates through AppManager and AppImageUpdate, hiding downloads in progress, and the media bar in calls.

## Decisions

- 1.10.0, a minor: it adds external AppImage updates.
- Still on the castLabs `v45.5.0+wvcus` build, the latest 45 available: the release notes repeat its Chromium limit.
- The Cloud sync notice is repeated: the app shows only the notes of the latest version.
- Installing this AppImage is a manual download for 1.9.0 users; automatic updates start from the next release.
- The media bar fix has an E2E test but was not checked in a real Meet call.
- Push the `pola-web` commits right after the app is published.

## Files

- `package.json`, `electron-builder.yml` (modified)
- `release-notes/1.10.0.md` (created)

## Verification

- Typecheck, lint and unit tests passed on the Mac. E2E suite and signed build not run yet.
