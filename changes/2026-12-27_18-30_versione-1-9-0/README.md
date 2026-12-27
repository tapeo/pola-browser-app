## Change

Version 1.9.0 (build 1025) and its release notes: the AppImage for Linux and New window in the menu of the Pola icon.

## Decisions

- 1.9.0, a minor: it adds a new package.
- New window was already declared as a desktop action, but without `Actions=` in the entry Linux ignored it. `desktop.entry` in `electron-builder.yml` adds the key to all three packages.
- Still on the castLabs `v45.5.0+wvcus` build, the latest 45 available: the release notes repeat its Chromium limit.
- The Cloud sync notice is repeated: the app shows only the notes of the latest version.
- Push the `pola-web` commits right after the app is published.

## Files

- `package.json`, `electron-builder.yml` (modified)
- `release-notes/1.9.0.md` (created)

## Verification

- Not run yet, the Mac was unreachable: end-to-end suite, signed build, and New window in the menu of a real package.
