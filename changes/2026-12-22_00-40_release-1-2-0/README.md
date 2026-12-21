## Change

Release 1.2.0: bumped `package.json` version to 1.2.0 and `electron-builder.yml` buildVersion to 1016, added the release notes, committed and pushed `main`, then built, signed, notarized and published with `pnpm release` on the Mac and installed the signed build into `/Applications`.

## Decisions

- Version 1.2.0 (minor: Linux support and tab drag and drop from the New tab panel since 1.1.0), build 1016.
- Release notes list only user-facing changes since 1.1.0.
- E2E is run separately before publishing because `pnpm release` runs typecheck, lint and unit tests only.

## Files

- `package.json`, `electron-builder.yml` (modified)
- `release-notes/1.2.0.md` (created)

## Verification

- On the Mac client: full `pnpm e2e` before `pnpm release`; `pnpm release` checks typecheck, lint, unit tests, builds macOS/Windows/Linux artifacts, notarizes and publishes; `scripts/install-app.mjs` installs `release/mac-arm64/Pola.app` into `/Applications`.
