## Change

Chrome-style top tabs: `settings.tabLayout` (`sidebar` | `top`) moves the tabs from the sidebar to a two-row bar at the top, with the space switcher, essentials, pinned tabs, folder chips, regular tabs with the page title, overflow count button and the navigation/address row.

## Decisions

- `tabLayout` is optional in the `settings` slice (no migration, synced with the other settings) and defaults to the sidebar.
- Layout: with `top`, the `left` region is 0 and `chrome-top` is `TOP_TABS_CHROME_HEIGHT` (80 px); `sidebarShown` is false (also during `tab-drag`), the edge peek and `shell.toggleSidebar` do nothing, and the launch glow is skipped.
- The top bar reuses `EssentialsGrid`, `NavButtons`, `UrlBar`, `TabIcon` and `IconButton`; its strip is `data-region="sidebar"` so the existing theme hooks (Haze, Glass, etc.) apply unchanged. No new region or part names were registered.
- Folder chips, the space switcher and the overflow `+N` button open native menus (`spaces.folderMenu`, `spaces.switchMenu`, `tabs.listMenu`), never HTML popovers, because the page is a `WebContentsView` above the renderer.
- Regular tabs: min width 120 px, max 200 px, then the strip scrolls with the wheel; the active tab is scrolled into view and the `+N` button counts the tabs not fully visible.
- The top bar reuses sidebar hooks but not `tab-list` on the scrolling strip: Glass has a `:has(> [data-part='tab-list'])` sidebar scroll rule that otherwise breaks the bar; the Essentials padding override uses `.topbar .topbar-strip .essentials` to beat Glass's sidebar rule.
- Not done yet: moving extensions icons/media/download/license/update into the top bar (only the puzzle → Extensions settings, downloads button, panel and settings are in the toolbar), freeze of tab widths after a close, passkey chooser width fallback, Windows/Linux 40 px native overlay height, and the two new E2E specs.

## Files

- `src/shared/common/types.ts`, `src/shared/common/settings.ts`, `src/shared/common/constants.ts`, `src/shared/common/i18n/catalog-common.ts`, `src/shared/common/i18n/catalog-main.ts` (modified)
- `src/features/shell/main/index.ts`, `src/features/shell/main/sidebar.ts`, `src/features/spaces/main/index.ts`, `src/features/spaces/main/tabDrop.ts`, `src/features/keybindings/main/index.ts` (modified)
- `src/features/spaces/renderer/SpaceSwitcher.tsx`, `FolderChip.tsx`, `StripTab.tsx`, `TabStrip.tsx` (created), `index.ts` (modified)
- `src/app/renderer/sidebar/TopBar.tsx` (created), `topbar.css` (created), `Sidebar.tsx`, `main.tsx` (modified)
- `src/features/themes/renderer/ThemeModeRow.tsx` (modified)
- `docs/features.md`, `docs/architecture.md`, `docs/themes.md` (modified)
- `changes/2026-12-29_13-50_tab-in-alto/README.md` (created)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (215 files, 1350 tests) and `pnpm build` passed on the Mac. Not tried by hand in the app.
- Proposed commit: `feat(tabs): add Chrome-style top tab bar`
