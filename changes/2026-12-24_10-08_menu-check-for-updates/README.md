## Change

"Check for Updates…" in the app menu was greyed out. It now works and opens Settings › About with the result.

## Decisions

- The menu no longer disables commands without a keyboard shortcut; this also enables "Show welcome" and "Toggle custom theme CSS"
- `updater.check` without arguments is interactive when it comes from the menu or a shortcut
- Settings opens even when a background check is already running

## Files

- `src/features/keybindings/main/index.ts` (modified)
- `src/features/updater/main/index.ts`, `engine.ts`, `engine.test.ts` (modified)
- `e2e/tests/updater.spec.ts` (modified)
