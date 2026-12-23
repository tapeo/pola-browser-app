## Change

A profile and a single site can now clear cookies, cache and site data without deleting the profile.

## Decisions

- New `browsing-data` feature; event `browsing-data.cleared { profileId, origin, site }` tells `web-push` and `side-panel`
- Use `session.clearData()` with explicit `dataTypes`: `clearStorageData()` without filters also wipes extension origins, and the default types include downloads
- Per site: cookies go for the registrable domain, storage and cache for the page origin only
- Background tabs are unloaded before clearing, visible ones reloaded after
- History, passwords, permissions, extensions and downloads are kept
- Site settings rows can be `kind: 'action'`, served by the provider's `run`
- Out of scope: time range, data type choice, cache only, per-site usage list, clear on quit

## Files

- `src/features/browsing-data/main/` (created)
- `src/shared/common/site.ts` (created)
- `src/shared/common/types.ts`, `src/shared/main/site-settings.ts` (modified)
- `src/features/site-settings/`, `src/features/web-push/main/index.ts`, `src/features/side-panel/main/index.ts` (modified)
- `src/app/renderer/settings/Settings.tsx`, `src/app/main/features.ts`, `eslint.config.mjs` (modified)
- `e2e/tests/browsing-data.spec.ts` (created)
- `docs/architecture.md`, `docs/features.md` (modified)
