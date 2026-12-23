## Change

Fixes the crash `Uncaught Exception: TabManager not initialized` that appeared when an auxiliary window (Settings) was open or a secondary window was closed, and in the extension tab callbacks. The view broadcast and the extension tab lookups no longer depend on the window context of whoever triggered them.

## Decisions

- The view state of a window is built only if that window is still alive; a closed window gets nothing. The previous fallback to the last focused window, which could send one window's state to another, is gone.
- Auxiliary windows (Settings and similar) are not in the main window map. Liveness is checked on the `BrowserWindow` itself, so they keep receiving the global state as before.
- `ViewRegistry.build` isolates each provider: one provider that throws is logged and skipped, the others still contribute.
- `link-preview` no longer requires a tab manager; a window without one has no preview.
- Extension callbacks (`assignTabDetails`, `selectTab`, `removeTab`) find the tab by its webContents with `findTabManagerByContentsId`, and run commands in the window that owns the tab. The tab hooks are bound to their own manager.
- The broadcast timer catches its own errors, so a failure can no longer reach the main process as an uncaught exception.

## Files

- `src/app/main/view-state.ts`, `view-state.test.ts` (created)
- `src/shared/main/view.ts`, `view.test.ts` (modified, created)
- `src/app/main/bootstrap.ts` (modified)
- `src/features/link-preview/main/index.ts` (modified)
- `src/features/extensions/main/runtime.ts` (modified)
- `e2e/tests/windows.spec.ts` (modified: Settings-window test)

## Verification

- Client: typecheck (node and web), full `eslint .`, full unit suite (172 files, 1075 tests) pass.
- E2E on client: `windows.spec.ts` and `features.spec.ts` (25 tests) pass on the fixed build, in one full run. Before the extension fix the media test timed out in 2 of 3 runs; after it, 3 of 3 passed.
- Not reproduced deterministically: the exact extension path of the report. A plain second-window tab did not reproduce the crash on HEAD, so no regression test guards that path yet.
