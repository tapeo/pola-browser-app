## Change

Make the Reading view button in the address bar hidden at rest, appearing with the same pop animation as Copy address on bar hover or focus, and keep it visible while the reading view is open. Fix the Copy address glyph so its pop plays from the first hover.

## Decisions

- `.url-action-glyph` is shared by Copy and Reading view; the pop animation runs whenever the glyph becomes visible, with no JavaScript trigger, and stays disabled under reduced motion.
- `.url-reader` follows the same show/hide rules as `.url-copy`, is always visible with `.active`, and stays visible while the chip is hovered only when active. The reader glyph key changes with open/closed so the pop replays on toggle.
- Copy keeps `copies` only to restart the confirmation timer; its glyph no longer depends on the counter.
- In a narrow `.url-bar` (`@container (width < 15rem)`) with a Reading view button, Copy is hidden unless it is showing the copied checkmark, preserving the main domain.
- Documentation in `docs/features.md` says the Reading view button appears on hover or focus or while the view is open.

## Files

- `src/app/renderer/sidebar/sidebar.css` (modified)
- `src/features/navigation/renderer/UrlBar.tsx` (modified)
- `src/features/navigation/renderer/CopyAddressButton.tsx` (modified)
- `docs/features.md` (modified)
- `e2e/tests/reader.spec.ts` (modified)
- `e2e/tests/address-bar.spec.ts` (modified)

## Verification

On the client: `pnpm typecheck`, `pnpm lint`, `pnpm test` (1383 passed), `pnpm build`, e2e `reader.spec.ts` + `address-bar.spec.ts` + `sidebar-touches.spec.ts` (19 passed), `top-tabs-panel.spec.ts` (3 passed).
