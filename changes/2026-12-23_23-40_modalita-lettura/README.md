## Change

Pola has a reading view: the article of a page on its own, over the page, opened from the address bar, ⌥⌘R (F9 on Windows and Linux), the View menu or the page context menu.

## Decisions

- New feature `src/features/reader/`, depending on `tabs` and `shell`. The view lives in the page (open shadow root), so address, history, zoom and session stay those of the tab.
- Article code is a second preload bundle (`out/preload/reader.js`), loaded on first use into the isolated world 999. `tab.js` only carries Readability's quick check.
- **The view is a modal `<dialog>` in the shadow root.** A popover plus `body.inert` was tried first and left the view inert on pages with an open modal. Do not go back to it. Esc must keep `preventDefault()`, or it also closes the site's own dialogs.
- **All preload builds use `isolatedEntries`** (experimental in electron-vite): without it `tab.js` and `reader.js` share a chunk, which a sandboxed preload cannot load. `scripts/check-preloads.mjs` runs at the end of `pnpm build`.
- Import Readability from its single files (`Readability.js`, `Readability-readerable.js`), not from the package index.
- While the view is open the root element gets `overflow: hidden`, to avoid a second scrollbar where scrollbars are always shown.
- `TabManager.setPageContextMenuHook` is now `addPageContextMenuHook`: several features can add items.
- Preferences are in the local `reader` slice, not synced.
- Accepted limit: a modal that a site opens after the reader inside its own shadow root stays on top; Esc and the shortcut still close the reader.

## Files

- `src/features/reader/` (created), `src/shared/common/i18n/catalog-reader.ts` (created), `scripts/check-preloads.mjs` (created)
- `e2e/tests/reader.spec.ts`, `e2e/harness/reader-pages.ts` (created)
- `electron.vite.config.ts`, `eslint.config.mjs`, `package.json`, `pnpm-lock.yaml`, `THIRD_PARTY_NOTICES.md` (modified)
- tabs, passwords, keybindings, address bar, icons, `src/app/` wiring (modified)
- `docs/architecture.md`, `features.md`, `keybindings.md`, `design.md` (modified)

## Verification

- Client (Apple Silicon): `typecheck`, `lint`, `vitest` (188 files, 1213 tests), `build`.
- e2e on a temporary copy of the worktree, built with placeholder Google credentials: full run 131 of 132, then `reader` and `link-preview` again after the last change, all passed.
- `tabs › pinned tab: hovering an inactive row unloads it without activating` is flaky on unchanged `main` too (14 of 38 failures there, 9 of 38 on this branch).
- Reader tried on real sites in background windows: Wikipedia, Il Post, overreacted.io, react.dev, paulgraham.com (no button there, the shortcut works).
- Not run: Windows and Linux, packaged builds, sites with a cookie wall, a manual session in a visible window.
