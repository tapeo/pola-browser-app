## Change

Releases no longer carry Google credentials: Cloud sync signs in through `polabrowser.com/api/oauth/google`, which holds the client ID and secret.

## Decisions

- The app knows only the service URL (`__POLA_SYNC_AUTH_URL__`). Official value in `scripts/release-build.mjs` (`SYNC_AUTH_URL`); builds from source have none and Sign in is disabled. Runtime override only in dev and E2E.
- `assertReleaseBundle` fails on `GOCSPX-` or `.apps.googleusercontent.com` in the packaged app. Do not put Google credentials back in any build.
- Only `invalid_grant` ends the session; any other service error keeps the user signed in.
- Same Google client with a second secret, so existing sessions and Drive files keep working. Disable the old secret about 14 days after the release, not before.
- The release workflow needs no repository secrets; `release.mjs` no longer reads `google.env`. `pnpm dev` still loads it, for `POLA_SYNC_AUTH_URL`.
- Before releasing: the service must be deployed with its variables and firewall rule, and the site texts updated (privacy policy, cloud sync pages).

## Files

- `src/features/sync/**` (modified, `shared/config.test.ts` created)
- `src/shared/common/i18n/catalog-services.ts` (modified)
- `electron.vite.config.ts`, `e2e/harness/app.ts` (modified)
- `scripts/release-build.mjs`, `scripts/release-config.mjs`, `scripts/release-config.test.ts` (modified)
- `scripts/release-build.d.mts`, `scripts/release-build.test.ts` (created)
- `.github/workflows/release.yml` (modified)
- `docs/building.md`, `docs/architecture.md`, `docs/features.md` (modified)
