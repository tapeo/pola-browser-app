## Change

GitHub builds Windows and Linux (`release.yml`); `pnpm release` on the Mac downloads them, builds and signs macOS and publishes. No signing key or certificate goes to GitHub.

## Decisions

- **Signing stays on the Mac.** Do not move the certificate, the Apple API key or the update signing key to GitHub: the user rejected it.
- **The workflow starts on a push to `main` that changes `release-notes/`**, or by hand. It has a read-only token and never uploads a release.
- **Never trigger on a release or tag:** the site and app read the newest releases feed entry, which would lack `latest.json`.
- **GitHub secrets:** only `POLA_GOOGLE_CLIENT_ID` and `POLA_GOOGLE_CLIENT_SECRET`, both inside the shipped app. The update public key and push server are written in `release.yml`.
- **The Mac token needs Actions read-only** to download the build files, kept 7 days.
- **`pnpm release`, `publish` and `verify` accept a commit `main` still contains**, so a later push does not fail the workflow; `--local` and `--build-only` stay strict. `--skip-checks` only with `--local` or `--build-only`.
- **`verify` does not need write access.**
- **Actions pinned to a SHA:** upload-artifact v7.0.2, the others as in `ci.yml`.

## Files

- `.github/workflows/release.yml`, `scripts/release-ci.mjs` with types and test (created)
- `scripts/release.mjs`, `release-config.mjs`, `release-github.mjs`, `release-record.mjs` with types and tests, `docs/building.md` (modified)
