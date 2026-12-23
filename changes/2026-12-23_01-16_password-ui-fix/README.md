## Change

Fix the password UI after the 1.06 screenshots: Settings › Passwords follows History’s FormGroup/toolbar/list layout, the menu closes after a row fills instead of reopening from restored focus, the menu no longer opens on page autofocus/programmatic focus, and overlays have enough shadow inset with click-through dismiss on the transparent border.

## Decisions

- The menu opens only after a trusted pointer click or Tab focus in the tab preload; clicking an already focused field reopens it. Autofocus and script focus do nothing, so the 500 ms click guard and `trustedGesture` message field were removed; menu clicks work immediately.
- `closeMenu(true)` restores page focus and sets `runtime.fieldSuppressUntil` for 400 ms on that webContents so the restored focus does not reopen the menu after filling a row; `cleanupContents` clears it.
- `OVERLAY_SHADOW_INSET` is now top 16, right 28, bottom 40, left 28 (fits `panel-shadow` blur/offset); clicking the root padding of the menu closes it and clicking the prompt padding dismisses it as Not now.
- Settings › Passwords uses `FormGroup`/`FormRow` for the switch and the Saved passwords action row (Add password / Import CSV / Export CSV), a `settings-toolbar` search field like History, a `.passwords-editor` card for add/edit, `FormGroup` rows with site initial badge + site/username and icon actions (show/hide, copy, More menu with Edit/Delete confirmation), and a History-like empty state. New catalog key `Saved passwords`.
- E2E helpers click tab/popup elements with trusted `sendInputEvent`; the quick-click test also verifies programmatic focus opens nothing and the menu closes after filling.

## Files

- `src/features/passwords/shared/{types,bounds}.ts`, `preload/{index,fields}.ts`, `main/{index,runtime,menu,context-menu,overlay-sync,lifecycle}.ts`, `renderer/{PasswordsSection.tsx,passwords.css}` (modified)
- `src/app/renderer/passwords/{PasswordsOverlay.tsx,passwords.css}`, `src/shared/common/i18n/catalog-passwords.ts` (modified)
- `e2e/tests/passwords.spec.ts` (modified)
- `docs/architecture.md` (modified)

## Verification

- Client: `npm run typecheck`, `npx eslint` on passwords and touched files, targeted vitest (28 passed), `npx electron-vite build`, Playwright `e2e/tests/passwords.spec.ts` (6 passed).
- Full `npm test` remains affected by unrelated in-progress theme work in the same checkout (guide/tokens docs sync).
