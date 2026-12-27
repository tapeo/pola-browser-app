## Change

In Glass, the license and update notices are frosted glass cards above the tab list: tab rows showed through them and took their clicks.

## Decisions

- In Glass the tab list runs under the block that follows it, so every block that can sit there needs `position: relative; z-index: 1` and its own surface in `glass.ts`.
- In dark mode the license card sets `--button-bg` to `--fill-2`, otherwise "Enter key" blends into the card.
- Other themes are unchanged.

## Files

- `src/features/themes/main/builtin/glass.ts` (modified)
- `src/features/themes/main/guide-template.md`, `docs/design.md`, `docs/themes.md` (modified)
- `e2e/tests/updater.spec.ts` (modified)
- `release-notes/1.9.0.md` (modified)

## Verification

- The Glass updater test failed before the fix (tab rows intercepted the click on Download) and passes after it.
- Client: Playwright `updater`, `themes`, `features` specs, `vitest run src/features/themes` (179 passed), lint, screenshots in Glass light and dark.
- Not checked: screenshot of the update notice, reduced transparency, Windows and Linux.
