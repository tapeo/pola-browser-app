## Change

Add a minimal local password manager integrated with the browser: encrypted `passwords.vault` file, login field menu in an overlay outside the page, save/update prompt, strong password generator, two-step login fill, CSV import/export and Settings › Passwords, with commands restricted to Pola views.

## Decisions

- Vault format `pola-passwords` version 1 in `userData/passwords.vault`: AES-256-GCM with random key protected by Electron async `safeStorage`; key blob in the same file; temp + `fsync` + rename with `passwords.bak`. Damaged main vault loads the backup read-only, blocks writes and is never overwritten; no secure storage means disabled feature with warning. Lazy load, immediate writes for changes, 5 s debounced `lastUsedAt`, single write for CSV import.
- Entries are common to all profiles (`profileId` recorded but unused); one login per site+username keeps the first profile; private tabs fill but do not record usage or prompt saving; `blockedSites` hosts for Never for this site; when Bitwarden or iCloud Passwords is active in the profile, `hasActivePasswordExtension` suppresses menu, context item, prompt and login tracking. Matching prefers exact host then registrable domain; HTTPS-saved logins never on HTTP; iframes only same-site; `secured` toggled by edited URL scheme.
- Overlay is a transparent WebContentsView (`passwords` renderer, bare preload, `data-window="passwords"`) with tight bounds, attached to the main or popup window; 500 ms click guard on menu picks. Page preload handles focus detection, frame rect via `postMessage` chain, keyboard, fill with native value setter and login attempt reporting; main validates sender frame URL/site before sending fills or accepting events. Save success is decided by top-frame page info (path changed or no visible password field after navigation/in-page/timeout).
- Commands: `passwords.list/add/update/remove/reveal/copy/setEnabled/exportCsv/importCsv/uiPick/uiMove/uiClose/promptSave/promptDismiss/promptNever`. Reveal/copy/export ask Touch ID via `passwords` platform drivers on macOS when `canPromptTouchID()`; Windows and Linux allow. `setPasswordsAuthOverride` is exposed on the E2E hook. Dialog open stub added in `dialogs.ts` for CSV import tests.
- `pola:command` in `bootstrap.ts` accepts only main window, registered renderer contents, auxiliary windows and tab contents (DRM warning page included). `isSecureStorageAvailable` unified in `src/shared/main/secure-storage.ts` (sync, license re-export it; async helpers added). `TabManager.setPageContextMenuHook` adds Insert password… on editable targets.
- Settings section `passwords` (after History) is lazy-loaded; deep link added to shell list. `WINDOW_NAMES` includes `passwords`; `docs/design.md` regenerated with `POLA_WRITE_THEME_GUIDE=1`. No sync, no master password, no 2FA/cards/notes/breach checks, no Chrome password import.

## Files

- `src/features/extensions/main/index.ts`, `src/features/passwords/{shared,main,preload,renderer}/*` (created; main split in `runtime`, `sites`, `overlay`, `overlay-sync`, `menu`, `login`, `context-menu`, `settings-ops`, `lifecycle`, `commands`, `vault`, `vault-format`, `codec`, `platform*`, `generator`, `index`; preload split in `index`, `fields`, `frame`)
- `src/app/renderer/passwords/*`, `src/app/preload/tab.ts`, `src/app/main/{bootstrap,features}.ts`, `electron.vite.config.ts`, `eslint.config.mjs` (modified/created)
- `src/features/shell/main/index.ts`, `src/features/tabs/main/manager.ts`, `src/features/themes/main/tokens.ts`, `src/shared/common/{types,i18n/messages,i18n/catalog-passwords}.ts`, `src/shared/main/{secure-storage,dialogs}.ts`, `src/features/sync/main/tokens.ts`, `src/features/license/main/vault.ts`, `src/app/renderer/settings/Settings.tsx` (modified/created)
- `e2e/harness/server.ts`, `e2e/tests/passwords.spec.ts` (modified/created)
- `docs/{architecture,features,themes,design}.md`, `SECURITY.md` (modified)

## Verification

- Client: `npm run typecheck`, `npm run lint`, `npm test` (all 1072 tests passed), `npx electron-vite build`, Playwright `e2e/tests/passwords.spec.ts` (5 passed), `smoke.spec.ts` (1 passed), `drm.spec.ts` (3 passed), `permissions.spec.ts` (1 passed), `link-preview.spec.ts` (6 passed).
