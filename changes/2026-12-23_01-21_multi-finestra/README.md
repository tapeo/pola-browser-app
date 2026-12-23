## Change

Multiple isolated browser windows: New window (⌘N / Ctrl+N), Close window (⇧⌘W / Ctrl+Shift+W), every new window starts from a deep copy of the current spaces, folders and tabs (fresh tab ids, only the active tab loaded) and is then independent from the others (active tab/space, navigation, loading, audio, recent/closed tabs, find, new-tab panel and side panel per window; profiles/theme/settings/extensions/history/passwords stay common). The primary window keeps the synced state; secondary windows persist in `windows.json` and reopen at restart when they were open. Open in new window clones the window and activates the matching tab without moving anything; closing a secondary window closes its own tabs. Window titles follow the active tab.

## Decisions

- Clicking a tab active in another window moves it to the current window (the previous window elects another tab or shows the New tab panel); only one window is reopened at startup, with all tabs in the sidebar.
- The current window is a shell concept (`getCurrentWindow`/`withWindow`/`runInContentsWindow`): focus events and IPC/keybinding senders set it, and commands run with a windowId runner. `LayoutRegistry` keeps motion, holds and cached snapshots per window; `spaces` keeps a per-window active overlay projected into the shared slice so `state.json` and cloud sync are unchanged; `TabManager` keeps per-window active/docked ids and attaches each tab view to one window at a time.
- Overlay views remember their owning window (`attachView`/`detachView`); the side panel belongs to the window where it was opened and moving it elsewhere moves the view and its resizer. New windows start in the current window's space on the New tab panel.
- The `electron-chrome-extensions` patch adds `moveTab` (rebinding a tab to another window without closing it) and fixes `onActivated` so tab details mark active tabs per window.
- Platform integration: macOS Dock menu ("New window") and `windowMenu` role (window list in the Window menu), Windows jump list through `setUserTasks` with `--new-window` in `second-instance`, Linux `desktop.desktopActions` in `electron-builder.yml` with `pola --new-window`.
- A new window reopens only once on the next launch; per-window bounds are saved for the last used window.

## Files

- `src/features/shell/main/index.ts`, `platform*.ts`, `sidebarPeek.ts` (modified)
- `src/shared/main/layout.ts`, `layout.test.ts`, `commands.ts` (modified)
- `src/app/main/bootstrap.ts`, `src/features/keybindings/main/index.ts` (modified)
- `src/features/spaces/main/index.ts`, `tabDrop.ts`, `tabContextMenu.ts`, `tabContextMenu.test.ts` (modified)
- `src/features/tabs/main/manager.ts`, `index.ts` (modified)
- `src/features/navigation/main/index.ts`, `link-preview/main/index.ts`, `find/main/index.ts`, `side-panel/main/index.ts`, `resizer.ts`, `site-settings/main/overlay.ts` (modified)
- `src/features/extensions/main/runtime.ts`, `patches/electron-chrome-extensions@4.10.0.patch`, `pnpm-lock.yaml` (modified)
- `src/features/default-browser/main/index.ts`, `electron-builder.yml`, `src/shared/common/types.ts`, `i18n/catalog-common.ts` (modified)
- `src/features/spaces/renderer/TabRow.tsx`, `EssentialsGrid.tsx`, `src/app/renderer/sidebar/sidebar.css` (modified)
- `e2e/tests/windows.spec.ts` (new)
- `docs/architecture.md`, `docs/features.md`, `docs/keybindings.md` (modified)

## Verification

- Server worktree: `tsc` node + web, `eslint .`, targeted unit tests (layout, tab context menu, keybindings, shell) and the full vitest suite (162 files passed; only pre-existing environment failures in `license/vault.test.ts` and `updater/engine.test.ts`, same on main).
- `electron-vite build` succeeds. Playwright `windows.spec.ts` could not run on this server (Electron lacks `libgtk-3`); needs a run on macOS, Windows 11 and Linux (X11 + Wayland), plus a manual check of moving a playing tab between windows on each system.
