## Change

Version 1.11.0 (build 1027) and its release notes: tabs at the top of the window, searchable passwords, Spaces settings and the theme-aware loading bar. It also carries the row-inset fallback, the profile menu window fix and the E2E window and navigation waits.

## Decisions

- 1.11.0, a minor: it adds the top tab bar, password search and Spaces settings.
- Still on the castLabs `v45.5.0+wvcus` build, the latest 45 available: the release notes repeat its Chromium limit.
- The Cloud sync notice is repeated: the app shows only the notes of the latest version.
- `--row-inset` falls back to `0rem`, not `0px` (no raw px in feature CSS) and not `0` (unitless is invalid in `calc()`).
- `navigation.profileMenu` falls back to `getMainWindow()`, not `getAllWindows()[0]`: the loading bar is a separate hidden window, so `getAllWindows()[0]` is no longer reliably the browser window. E2E helpers select the window by its `/sidebar/index.html` URL.
- In E2E, wait for a page with `runtime.navigationEndedAt !== null && !runtime.navigating && !runtime.loading`; `runtime.loaded` does not mean navigation finished. Folder drags use `page.mouse` with `{ steps: 5 }` after the sidebar DOM shows the previous move.
- Unstable E2E tests observed in parallel shards, then passed solo repeats: `loading-bar.spec.ts` page cover (failed once in a shard, 4/5 solo) and `browsing-data.spec.ts` extensions keep their data (failed once in a shard, 5/5 solo).
- First release through the GitHub `release.yml` workflow; if the workflow fails on missing secrets, they must be uploaded with `pnpm release-setup` on the Mac.

## Files

- `package.json`, `electron-builder.yml` (modified)
- `release-notes/1.11.0.md` (created)
- `src/app/renderer/sidebar/sidebar.css`, `src/features/navigation/main/index.ts` (modified)
- `e2e/harness/app.ts`, `e2e/tests/drm.spec.ts`, `e2e/tests/features.spec.ts`, `e2e/tests/link-preview.spec.ts`, `e2e/tests/newtab.spec.ts`, `e2e/tests/profiles.spec.ts`, `e2e/tests/suggestions.spec.ts` (modified)

## Verification

- On the Mac: `pnpm typecheck`, `pnpm lint`, `pnpm test` (220 files, 1369 tests) and `pnpm build` passed; the E2E shards and repeats passed apart from the intermittent failures noted above.
