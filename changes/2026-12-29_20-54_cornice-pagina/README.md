## Change

Adds Settings › Appearance › Page frame: the page and side panel sit inside an 8 px frame in the theme colors, like Arc, while the corner shape follows the theme (`content-radius`, defaulting to `radius-lg`, so square themes stay square); off by default, applied at once, saved in the `settings` slice and integrated with every built-in theme.

## Decisions

- The option only decides whether the page is set apart from the window edges; the theme decides the shape. `settings.framedContent?: boolean`, absent = off, no migration (like `launchGlow` and `tabLayout`). `shell.updateSettings` accepts the patch; toggle lives under Tab position in `ThemeModeRow`.
- `CONTENT_GUTTER = 8` is a shared constant, not a token: `LayoutRegistry` reads it from the `content-gutter` region registered by `shell`. `contentRadius` comes from `layout.setContentRadius()` fed by `themes` (`content-radius`, then `radius-lg`, then 10); `content-radius` is a new 0-24 px length/metric token defaulting to `var(--radius-lg)` and `0` is a valid square shape. Terminal Paper relies on its `radius-lg: 0` (no explicit `content-radius`): square corners with the 8 px margin and its thin border.
- Flush formulas stay byte for byte identical when the option is off. Framed: `sidebarInset = max(gutter, sidebarWidth)`, gutter margin on the opposite/bottom side, `min(gutter, panelWidth)` between page and panel, top margin only when `chromeTop` is 0. Panel keeps its header at `chromeTop` and loses the bottom gutter.
- `LayoutSnapshot` exposes `gutter`, `contentRadius`, `sidebarInset`; `contentFrame()` (`src/shared/common/contentFrame.ts`) derives the window-relative geometry once from a snapshot for both `layout-frame` (bootstrap) and `ViewState.contentFrame` (`tabLeft/tabRight/tabTop/tabBottom`, `panelRight/panelGap`, `resizerLine`). `useLayoutMotion` and the panel resizer only write/read those values; `shared/common/sidebar.ts` is gone.
- Native views get the same radius through `WebContentsView.setBorderRadius()`: `TabManager.setViewBounds(entry, rect, radius)` caches radius separately from bounds and resets both when a view is recreated; preview keeps `PREVIEW_CORNER_RADIUS` (0 in HTML full screen); `promotePreview` no longer clears the radius by hand. Do not call `setBorderRadius(0)` on a fresh view in flush mode: on macOS that extra native call delayed loads enough to open the loading bar window in `features.spec.ts`.
- New theme region `frame` (`data-region='frame'`, `.window-frame` inside the sidebar renderer) paints the full window behind everything with `sidebar-bg` over `chrome-bg`; `:root[data-content-frame='framed' | 'flush']` comes from `applyThemeView`. `.content-card` replaces `.content-placeholder` while framed, with the same rect/radius, `overflow: hidden`, `corner-shape: round`, `outline` and `box-shadow: var(--content-shadow)`.
- Themes: Glass paints `window-bg` on the content while framed so the card stays visible; Haze moves grain and wash to `frame` and makes the sidebar transparent; Dune draws the hills band on `frame` at `gutter + radius`; Dusk, System and High contrast need nothing. macOS System keeps the native window material; HTML full screen zeroes gutter and radius, macOS native full screen keeps them. The link preview card keeps its fixed 10 px radius (unchanged from before).
- CSS: added vars `--content-gutter`, `--content-frame-radius`, `--tab-live-top`, `--tab-live-bottom`, `--panel-live-right`, `--panel-live-gap`, `--panel-resizer-line` (use `0rem` fallbacks, not `0px`: `no-raw-px.test.ts`); sidebar/top bar/title bar transparent while framed, find bar on the frame, panel header positioned by `--panel-live-right`, sidebar resizer inside the sidebar padding, `.window-drag-strip` drags the top gutter when `windowChromeTop` is 0.
- `e2e/theme-captures.mjs` accepts `POLA_CAPTURE_FRAMED=1` and suffixes captures with `-framed`; composed captures still draw rectangular native layers, so real corners need real screenshots on an unlocked Mac.

## Files

- `src/shared/common/constants.ts`, `types.ts`, `settings.ts`, `contentFrame.ts` (created), `i18n/catalog-themes.ts`, `shared/common/sidebar.ts`, `sidebar.test.ts` (deleted) (modified)
- `src/shared/main/layout.ts`, `layout.test.ts`, `src/shared/renderer/theme.ts`, `src/shared/renderer/ui/tokens.generated.css` (modified)
- `src/features/shell/main/index.ts`, `src/features/navigation/main/panelBounds.ts`, `panelBounds.test.ts`, `src/features/spaces/main/tabDropBounds.ts`, `tabDropBounds.test.ts`, `src/features/side-panel/main/index.ts`, `resizerBounds.ts`, `resizerBounds.test.ts`, `src/features/shell/main/sidebarPeekBounds.test.ts`, `src/features/link-preview/main/index.ts`, `src/features/tabs/main/manager.ts` (modified)
- `src/features/themes/main/token-registry.ts`, `tokens.ts`, `index.ts`, `guide-template.md`, `builtin/glass.ts`, `haze.ts`, `dune.ts`, `terminal-paper.ts`, `src/features/themes/renderer/ThemeModeRow.tsx` (modified)
- `src/app/main/bootstrap.ts`, `src/app/renderer/sidebar/Sidebar.tsx`, `sidebar.css`, `topbar.css`, `useLayoutMotion.ts`, `src/app/renderer/panelresizer/main.tsx` (modified)
- `docs/architecture.md`, `docs/design.md`, `docs/features.md`, `docs/themes.md`, `e2e/theme-captures.mjs`, `e2e/tests/framed-content.spec.ts` (created) (modified)

## Verification

- On the Mac via `ssh client`, after `corami sync flush`: `pnpm typecheck`, `pnpm lint`, `pnpm test` and `pnpm build`; `docs/design.md` regenerated with `POLA_WRITE_THEME_GUIDE=1`.
- E2E: `tests/framed-content.spec.ts` (page frame toggle, geometry, native bounds, Terminal Paper square at 0 px then System back to 10 px, restart) plus `sidebar-right`, `tab-drop`, `link-preview`, `top-tabs-panel`, `themes` and `features`.
- Not done: visual check on an unlocked Mac (Terminal Paper light and dark, thin border without shadow, panel open), theme captures; Windows and Linux were not run.
