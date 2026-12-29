## Change

Version 1.12.0 (build 1028) and its release notes: the page frame, faster opening of unloaded tabs and readable System theme colors. It carries the three commits after 1.11.0: `999179a2`, `319569ff` and `0760ddf0`.

## Decisions

- 1.12.0, a minor: it adds the Page frame setting.
- Still on the castLabs `v45.5.0+wvcus` build, the latest 45 available: the release notes repeat its Chromium limit.
- The Cloud sync notice is repeated: the app shows only the notes of the latest version.
- E2E: the full suite passed with `--max-failures=0` (205 tests). During the earlier runs that stopped at the first failure, `browsing-data.spec.ts` extensions keep their data and `loading-bar.spec.ts` page cover failed once each; both passed on solo repeats (`browsing-data` 4/4, `loading-bar` page cover 6/8), the same intermittent failures noted in 1.11.0.
- The page frame was not checked visually on an unlocked Mac, nor run on Windows and Linux; it is off by default. The tabs benchmark was not run, so the notes carry no numbers.

## Files

- `package.json`, `electron-builder.yml` (modified)
- `release-notes/1.12.0.md` (created)

## Verification

- On the Mac via `ssh client`, after `corami sync flush`: `pnpm typecheck`, `pnpm lint`, `pnpm test` (222 files, 1388 tests) and `pnpm build` passed; the full E2E suite passed with `--max-failures=0` (205 tests).
