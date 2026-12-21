## Change

Release 1.1.0: bumped `package.json` version to 1.1.0 and `electron-builder.yml` buildVersion to 1015, added the release notes, then built, signed, notarized and published with `pnpm release` on the Mac and installed the build into `/Applications`.

## Decisions

- Version 1.1.0 (minor: new features since 1.0.5), build 1015.
- Release notes list only user-facing changes since 1.0.5; E2E not included in `pnpm release`, run separately on the Mac before publishing.

## Files

- `package.json`, `electron-builder.yml` (modified)
- `release-notes/1.1.0.md` (created)
