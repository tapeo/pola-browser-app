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

## Follow-up: the crash came back on quit

The fixes above covered the view broadcast and the extension callbacks, but not the IPC listeners and webContents events of the pages. On quit, a page still loading (for example `about:blank`) asked the link preview state synchronously after its window had been removed; `getTabManager()` then threw and the error dialog appeared (8 of 8 runs on the Mac with tabs loading, 0 of 8 when only a window closed).

- `withOwnerTab(contentsId, fn)` in `src/features/tabs/main/index.ts` finds the tab that owns the contents in any window and runs `fn` in that tab's window context. It returns `null` when no tab owns them.
- Used by: `link-preview` (state query, open link, escape, state push), `drm` (warning request, finish-load, navigation), `navigation` (swipe, tab loading), `find` (found-in-page), `media` (state), `webauthn` (active tab check), `passwords` (popup profile, page context), `extensions` (`assignTabDetails`), `bootstrap` (command sender check).
- `overlay-sync` `selectPrompt` uses the focused window's manager when there is one, and falls back to the prompts alone.
- `media` `makeTabSnapshot` looks up the manager only after the tab record is found.
- `TabManager.windowId` is now `readonly` and public.
- ESLint rule (`eslint.config.mjs`): no `getTabManager()` directly inside an `ipcMain.on` / `ipcMain.handle` callback. It does not see calls made through helper functions.

### Files (follow-up)

- `src/features/tabs/main/index.ts`, `index.test.ts` (`withOwnerTab`, created)
- `src/features/tabs/main/manager.ts`, `src/features/link-preview/main/index.ts`, `src/features/drm/main/index.ts`, `src/features/navigation/main/index.ts`, `src/features/find/main/index.ts`, `src/features/media/main/index.ts`, `src/features/webauthn/main/native-handler.ts`, `src/features/passwords/main/sites.ts`, `src/features/passwords/main/overlay-sync.ts`, `src/features/extensions/main/runtime.ts`, `src/app/main/bootstrap.ts`, `eslint.config.mjs`
