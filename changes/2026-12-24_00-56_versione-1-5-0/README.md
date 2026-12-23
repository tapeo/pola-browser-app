## Change

Version 1.5.0 (build 1020) and its release notes; two docs still described the Google client variables.

## Decisions

- 1.5.0, not 1.4.1: it adds reading view, site profiles and clearing browsing data.
- Pushing `release-notes/1.5.0.md` to `main` starts `release.yml`. Then `pnpm release --draft` on the Mac, then `pnpm release publish`.
- Publish the `pola-web` texts and changelog right after the app, and disable the old Google secret about 14 days later.

## Files

- `package.json`, `electron-builder.yml` (modified)
- `release-notes/1.5.0.md` (created)
- `docs/features.md`, `docs/architecture.md` (modified)
