## Change

Download management moved from the sidebar into a dedicated Downloads window like Settings; the sidebar keeps the progress bar, the footer button and the progress ring, and the list lives in its own page.

## Decisions

- Dedicated window rather than a Settings section: own renderer page `downloads`, `BrowserWindow` 520×560 (min 420×320), hiddenInset, sidebar vibrancy, traffic lights `{ x: 18, y: 19 }`; bounds remembered in memory until quit. `createAuxiliaryWindow` in `shell` is shared by Settings and Downloads and reapplies the theme material to all auxiliary windows.
- Single window: `downloads.togglePanel` keeps its id (user keybindings stay valid), scope `any` (works from inside the Downloads window), default ⌥⌘L. If the Downloads window is focused it closes, otherwise it opens or focuses it. Menu item moved from View to Window.
- Window never opens by itself: confirmation sheet, Save As panel and quit warning stay parented to the main window; feedback stays in `DownloadBar`, the footer ring and the Dock.
- New command `downloads.openFolder` opens the download folder from the window footer.
- Window layout: 52px toolbar with title, summary and `Clear list` (disabled when nothing finished); list rows with always-visible actions and double-click to open completed files; empty state `No downloads` / `Files you download appear here.`; 36px footer `Saving to ~/…` + `Open folder`.
- Removed: `ViewState.sidebarMode`, shell `getSidebarMode`/`setSidebarMode`, `DownloadsView` in the sidebar and its CSS.
- `ViewState` updates reach the Downloads window like Settings; it must call `useThemeStyles(view)`.

## Files

- `src/features/shell/main/index.ts` (modified)
- `src/features/downloads/main/index.ts` (modified)
- `src/features/downloads/main/window.ts` (created)
- `src/features/downloads/renderer/downloadItem.tsx` (created)
- `src/features/downloads/renderer/DownloadBar.tsx` (created)
- `src/features/downloads/renderer/DownloadsWindow.tsx` (created)
- `src/features/downloads/renderer/DownloadsView.tsx` (deleted)
- `src/features/downloads/renderer/index.ts` (modified)
- `src/app/renderer/downloads/index.html`, `main.tsx`, `Downloads.tsx`, `downloads.css` (created)
- `src/app/renderer/sidebar/Sidebar.tsx`, `sidebar.css` (modified)
- `src/features/keybindings/main/index.ts` (modified)
- `src/shared/common/types.ts` (modified)
- `electron.vite.config.ts` (modified)
- `docs/keybindings.md`, `docs/architecture.md`, `README.md` (modified)
- `e2e/tests/profiles.spec.ts`, `e2e/screenshots.mjs` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm e2e` on the Mac.
- `node e2e/screenshots.mjs` for the downloads window screenshots.
