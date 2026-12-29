## Change

Page loading now shows a theme-aware animated bar and replaces the white page with the theme background and clear error, interrupted and crash screens.

## Decisions

- `loading-bar` is a theme token whose default is `var(--accent)`; when the accent contrasts less than 3:1 with `window-bg`, it falls back to `label` unless the theme sets `loading-bar` explicitly. The check also applies to the `content` region and parts.
- The bar view is a hidden `about:blank` popup from the main window (same renderer process) injected with its DOM and theme by the sidebar renderer; the main process only handles bounds, visibility and loading state.
- The bar sits at the top center of the page (136×10 view), ignores mouse events, never takes focus, hides in HTML full screen and is closed and recreated when the main window navigates.
- Waiting background is `window-bg`; a new page stays hidden until `did-navigate`, while an already open page stays visible until the next one arrives; `about:blank` popups filled by scripts are excluded.
- The animation uses transforms and opacity: 150 ms delay, 1.6 s pulse, expansion at 3 s for 0.35 s, a 1.12 s segment cycle and a 0.3 s close; reduced motion keeps it still.
- Error, interrupted and crash screens live in the sidebar `content-placeholder` and use `label`, `label-2` and button tokens. Crashed tabs reload by recreating the view; failed or interrupted tabs reload the recorded URL.

## Files

- `src/features/themes/main/token-registry.ts`, `tokens.ts`, `part-registry.ts`, `loading-bar-vars.ts`, `loading-bar-vars.test.ts`, `resolve.ts`, `parts-resolve.ts`, `guide-template.md` (created/modified)
- `src/shared/renderer/ui/tokens.generated.css`, `src/shared/renderer/theme.ts`, `src/shared/renderer/raw.d.ts` (modified/created)
- `docs/themes.md`, `docs/design.md` (modified)
- `src/features/tabs/shared/loadingBar.ts`, `pageCover.ts`, `pageCover.test.ts` (created)
- `src/features/tabs/main/page-loading.ts`, `page-loading.test.ts`, `loading-bar.ts`, `manager.ts`, `index.ts` (created/modified)
- `src/app/renderer/loadingbar/index.html`, `main.ts`, `loadingBarDocument.tsx` (created)
- `src/app/renderer/sidebar/useLoadingBar.ts`, `PageCover.tsx`, `Sidebar.tsx`, `sidebar.css` (created/modified)
- `src/features/spaces/renderer/TabIcon.tsx` (modified)
- `src/shared/common/types.ts`, `src/shared/common/i18n/catalog-common.ts` (modified)
- `e2e/harness/server.ts`, `e2e/tests/loading-bar.spec.ts` (modified/created)
- `docs/features.md`, `THIRD_PARTY_NOTICES.md` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test` passed on the Mac; the new loading bar and page cover E2E tests and the existing tabs, new tab, themes, smoke and pinned URL E2E suites passed.
