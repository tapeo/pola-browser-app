## Change

Version 1.5.1 (build 1021) and its release notes: Chrome import icons and the greyed out app menu items.

## Decisions

- 1.5.1, a patch: it only contains fixes.
- The Cloud sync notice of 1.5.0 is repeated: the app shows only the notes of the latest version, so someone updating from 1.4.0 would otherwise miss it.
- Publish the `pola-web` changelog right after the app.
- `e2e/tests/identity.spec.ts` is intermittent (8 of 20: `sec-ch-ua` missing on the first request), cause unproven; 1.5.1 was released with it, the identity code is unchanged since 1.5.0.

## Files

- `package.json`, `electron-builder.yml` (modified)
- `release-notes/1.5.1.md` (created)
