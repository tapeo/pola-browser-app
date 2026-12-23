## Change

Align the password surfaces with Pola’s design: compact suggestion-style menu, compact top-anchored save prompt card with shadow inset, icon actions and overflow menu in Settings › Passwords; fix quick menu clicks swallowed by the 500 ms guard.

## Decisions

- Overlay views now include `OVERLAY_SHADOW_INSET` margins so `panel-shadow` is never clipped; panels use `--window-bg` with bordered `--text-bg` controls, `--radius-lg` corners and New Tab-like compact rows (`MENU_ROW_HEIGHT` 34, `MENU_PADDING` 4, grey `--fill-2` selection, user/key icons).
- The save prompt is a 340×132 card at the top-left of the tab area (top-right when the sidebar is on the right), with site badge, title, site subtitle, username field and Never for this site / Not now / Save actions; Enter in the username field saves, Esc dismisses.
- The 500 ms click guard now applies only when the menu opened without a trusted pointer/tab gesture (`trustedGesture` from the tab preload); a field clicked by the user accepts the next overlay click immediately. Programmatic focus keeps the 500 ms guard.
- New semantic icon keys `user`, `key`, `copy`, `edit`, `trash`, `show`, `hide`, `more` in `shared/common/icons.ts`; Settings › Passwords uses icon buttons for show/hide/copy and a More menu for edit/delete with confirmation.

## Files

- `src/features/passwords/shared/{types,bounds,bounds.test}.ts`, `preload/{index,fields}.ts`, `main/{index,runtime,menu,context-menu,overlay-sync}.ts`, `renderer/{PasswordsSection.tsx,passwords.css}` (modified)
- `src/app/renderer/passwords/{PasswordsOverlay.tsx,passwords.css}`, `src/shared/common/i18n/catalog-passwords.ts`, `src/shared/common/icons.ts` (modified)
- `e2e/tests/passwords.spec.ts` (modified; trusted quick click, programmatic-focus guard and prompt button click tests)
- `docs/architecture.md`, `docs/features.md`, `docs/design.md` (modified)

## Verification

- Client: `npm run typecheck`, `npm run lint`, `npx electron-vite build`, targeted `vitest` on `src/features/passwords` (28 passed), Playwright `e2e/tests/passwords.spec.ts` (6 passed, including trusted quick click, programmatic-focus guard and prompt button click).
- Full `npm test` has 3 failures in unrelated in-progress theme files (guide/tokens docs sync) touched by another writer in the same checkout; none in passwords.
