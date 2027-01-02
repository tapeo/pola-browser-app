## Change

Add the opt-in `sharedWindowTabs` setting (Settings › General › Same tabs in every window) so every window shows the same spaces, pinned tabs and open tabs, kept in step live.

## Decisions

- `sharedWindowTabs?: boolean` in settings slice (undefined = off), no migration; command `shell.setSharedWindowTabs` asks before enabling with several windows open.
- Shared mode: one `TabManager` attached to all windows (`attachWindow`/`detachWindow`, per-window `LoadingBarController`), `handlesByWindow` maps every window to the primary `tabs` and `spaces` slices.
- Active space and active tab stay per window in `windowActiveByWindow` in `spaces/main/index.ts`; `getSpacesSlice` merges the overlay, `sliceMutate` writes the shared structure plus the calling window's active ids and reconciles other windows (`electActiveTab` skips tabs active/docked in another window).
- Tabs are visible in one window at a time: `activateTab` focuses the other window unless `force`, `tabs.showInWindow` moves it and clears the source window; `inOtherWindow` is back in the tabs view and `Show in this window` is back in the tab context menu when it is true.
- Runtime toggles: enabling merges secondary windows into the home window's state (secondary managers closed, their overlays reset to null active tab); disabling clones tabs/spaces per leaving window with fresh tab ids and isolated managers. Settings listeners in `tabs` and `spaces` run in registration order (tabs first, it creates the clone maps that spaces reads). Enabling does not re-emit the kept window's active tab and the confirm dialog parent is the focused window, so the Settings window stays open and in front; the new tab panel opens without taking focus when its window is not the focused browser window.
- Window close in shared mode detaches views without closing them; `prepareClose` only for the last window or quitting; secondary windows persist only `activeSpaceId` in `windows.json`.
- `manager.ts` tab-bound webContents/timer listeners use `boundForTab` / `getOwnerWindowId`; keep that for any new tab event listener.
- Other features: memory considers a tab active when shown in any window; notifications use `getOwnerWindowId`; media tracks last active tab per window (`tab.activated` carries `windowId`); the new tab panel opens only if the event window is focused or the panel is not open elsewhere; `getTabManagers()` is deduplicated.

## Files

- `src/shared/common/types.ts` (modified)
- `src/shared/common/settings.ts` (modified)
- `src/shared/common/settings.test.ts` (modified)
- `src/shared/common/i18n/catalog-settings.ts` (modified)
- `src/shared/main/windows-file.ts` (modified)
- `src/features/shell/main/index.ts` (modified)
- `src/app/renderer/settings/Settings.tsx` (modified)
- `src/features/spaces/renderer/SpacesSection.tsx` (modified)
- `src/features/spaces/main/tabContextMenu.ts` (modified)
- `src/features/spaces/main/tabContextMenu.test.ts` (modified)
- `src/features/spaces/main/index.ts` (modified)
- `src/features/spaces/main/panelTabs.ts` (modified)
- `src/features/tabs/main/manager.ts` (modified)
- `src/features/tabs/main/index.ts` (modified)
- `src/features/tabs/main/index.test.ts` (modified)
- `src/features/navigation/main/index.ts` (modified)
- `src/features/memory/main/index.ts` (modified)
- `src/features/notifications/main/index.ts` (modified)
- `src/features/media/main/index.ts` (modified)
- `e2e/tests/windows.spec.ts` (modified)
- `docs/features.md` (modified)
- `docs/architecture.md` (modified)

## Verification

`pnpm typecheck`, `pnpm lint`, `pnpm test` (1433 passed), `pnpm build`, `pnpm exec playwright test -c e2e/playwright.config.ts windows.spec.ts` (9 passed, including two shared-mode tests).
