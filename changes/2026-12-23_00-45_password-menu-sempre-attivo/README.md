## Change

Always offer Pola’s password menu, generator, prompt and login tracking even when Bitwarden or iCloud Passwords is active in the profile; the user controls the choice by turning extensions off in Settings › Extensions.

## Decisions

- Removed the extension suppression (`hasActivePasswordExtension`, `extensionSuppressesPasswords`) and the `passwords` → `extensions` dependency; no check on active extensions in menus, context menu or login tracking.
- `changes/2026-12-22_18-42_password-manager/` stays untouched; its suppression rule is superseded by this entry.

## Files

- `src/features/passwords/main/runtime.ts`, `menu.ts`, `login.ts`, `context-menu.ts` (modified)
- `src/features/extensions/main/index.ts`, `eslint.config.mjs` (modified)
- `docs/architecture.md`, `docs/features.md` (modified)

## Verification

- Client: `npm run typecheck`, `npm run lint`, `npm test`, `npx electron-vite build`, Playwright `e2e/tests/passwords.spec.ts`.
