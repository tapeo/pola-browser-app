## Change

Version 1.13.0 (build 1029) and its release notes: the clearer address bar, separate light and dark theme slots with the Appearance card redesign, Tab completion in the new tab panel, and the password and spoofing fixes. It carries `2b9ec0f5`, `0d4d28b6` and `bf4b7deb`, plus the merge `a95c2610` of `origin/main` (README and statistics docs).

## Decisions

- 1.13.0, a minor: it adds functions to the address bar and the new tab panel and redesigns Settings › Appearance.
- Still on the castLabs `v45.5.0+wvcus` build, the latest 45 available: the release notes repeat its Chromium limit and the Cloud sync notice.
- New "Before you update" note: a light-only or dark-only theme that had switched Pola's mode returns to the previous appearance; the mode is changed from Settings › Appearance.
- E2E: the full suite in 3 parallel groups had 3 failures: `features` popup/noopener, `profiles` changing a tab's profile and the known intermittent `browsing-data` extensions keep their data. The first two repeated 3/3; `browsing-data` passed 3/3 solo.
- Cause of the first two: the window counts included the hidden `Pola loading bar` child window. On the 1.12.0 source (`git restore --source=7462d4bf --worktree -- src`) the same `profiles` assertion failed 1/3 and `features` passed 3/3, so the fragility was pre-existing. Fixed the tests in `test(e2e): ignore the hidden loading bar window when counting windows`, no product change.
- After the test fix: `typecheck`, `lint`, `build`; both tests `--repeat-each=3` passed 6/6; `features.spec` (24), `profiles.spec` (10) and `site-profiles.spec` (7) passed. The full suite was not re-run after the fix: `src/` was identical to the one already tested.
- Only macOS was tested: E2E does not run on Windows and Linux and CI there has none, so the new address bar, theme cards and Tab completion were not tried on those systems.

## Files

- `package.json`, `electron-builder.yml` (modified)
- `release-notes/1.13.0.md` (created)

## Verification

- On the Mac via `ssh client`, after `corami sync flush`: `pnpm typecheck`, `pnpm lint`, `pnpm test` (223 files, 1389 tests) and `pnpm build` passed; E2E as recorded in Decisions.
