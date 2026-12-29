## Change

Add a searchable password panel that opens from a login field, the page context menu and the `Shift+Cmd+P` shortcut, without adding any persistent toolbar button.

## Decisions

- No button in the toolbar or address bar: the panel opens from a login menu row (`Search all passwords…`), from `Insert password…` in the page context menu when the site has no saved accounts, or from `passwords.search` (`Shift+Cmd+P`, Edit › Search passwords…).
- The panel is a third `PasswordsOverlayView` kind (`panel`) on the same `passwords` overlay; it is centered near the top when opened from the keyboard and beside the field when opened from one.
- The panel shows every entry as `{ id, site, username, siteMatch, fillable }` metadata only, filters locally by site and username, and fills through `passwords.panelFill`, which rechecks site and frame at click time; other-site entries can be shown and copied but never filled.
- `Compila` is shown only when the page has a login field (from a field it always is; from the shortcut it depends on the tab's last `pola:passwords:fields-info`).
- The search row appears on login-capable fields (password field or `hasPasswordField`, or any account suggestion) and never on `new-password`; when it is the only item it is not preselected and the preload lets Enter submit the form.
- The panel works with the Propose switch off; the field menu and context menu item stay behind the switch.
- `Aggiungi` opens Settings › Passwords with the site prefilled (`ViewState.passwords.addSite` consumed by `passwords.consumeAddSite`); `Gestisci tutte` opens the Passwords section.
- Copied passwords are cleared from the clipboard after 60 seconds only if the clipboard still holds the copied password.
- Gotcha for E2E: `openPage` returns before the page has loaded; wait for `document.readyState` and the fields-info message before expecting `Compila`.

## Files

- `src/shared/common/types.ts`, `src/shared/common/i18n/catalog-passwords.ts` (modified)
- `src/features/passwords/shared/types.ts`, `bounds.ts`, `bounds.test.ts`, `clipboard.ts` (created), `clipboard.test.ts` (created) (modified)
- `src/features/passwords/main/runtime.ts`, `menu.ts`, `overlay-sync.ts`, `context-menu.ts`, `index.ts`, `lifecycle.ts`, `settings-ops.ts`, `commands.ts`, `panel.ts` (created), `clipboard.ts` (created) (modified)
- `src/features/passwords/preload/index.ts`, `src/features/passwords/renderer/PasswordsSection.tsx` (modified)
- `src/app/renderer/passwords/PasswordsOverlay.tsx`, `passwords.css` (modified)
- `src/features/keybindings/main/index.ts` (modified)
- `e2e/tests/passwords.spec.ts` (modified), `e2e/tests/passwords-panel.spec.ts` (created)
- `docs/features.md`, `docs/architecture.md` (modified)
- `changes/2026-12-29_14-04_ricerca-password/README.md` (created)

## Verification

- On the Mac: `pnpm typecheck`, `pnpm lint`, `pnpm test` (217 files, 1357 tests), `pnpm build`, and the passwords E2E specs (`passwords.spec.ts`, `passwords-flow.spec.ts`, `passwords-detection.spec.ts`, `passwords-panel.spec.ts`, 32 tests) all passed.
- Proposed commit: `feat(passwords): add searchable password panel`
