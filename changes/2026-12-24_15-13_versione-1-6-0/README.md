## Change

Version 1.6.0 (build 1022) and its release notes: removing user themes and the right sidebar fixes.

## Decisions

- 1.6.0, a minor: it adds removing a theme.
- The Cloud sync notice of 1.5.0 is repeated: the app shows only the notes of the latest version, so someone updating from 1.4.0 would otherwise miss it.
- Publish the `pola-web` changelog right after the app.
- All 147 e2e tests passed, `identity.spec.ts` included; it was intermittent at 1.5.1 and its cause is still unproven.
- The traffic lights on a right sidebar and the move of a removed theme to the Trash were not checked by hand before the release.

## Files

- `package.json`, `electron-builder.yml` (modified)
- `release-notes/1.6.0.md` (created)
