## Change

Version 1.8.0 (build 1024) and its release notes: copy address, the sidebar touches, site colors on essentials and the frosted Glass cards.

## Decisions

- 1.8.0, a minor: it adds features.
- Built with `pnpm release --local`, like 1.7.0: the EVS credentials stay on the Mac.
- Still on the castLabs `v45.5.0+wvcus` build, the latest 45 available: the release notes repeat its Chromium limit.
- The Cloud sync notice is repeated: the app shows only the notes of the latest version.
- The end-to-end suite passed on the same code (179 of 179); only one label changed afterwards.
- Publish the `pola-web` changelog right after the app.

## Files

- `package.json`, `electron-builder.yml` (modified)
- `release-notes/1.8.0.md` (created)
