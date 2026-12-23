## Change

Center the password save prompt horizontally near the top of the tab area instead of anchoring it top-left (or top-right with the sidebar on the right).

## Decisions

- `promptBounds(viewport)` now centers the overlay view inside `layout.tab` (`x = viewport.x + (viewport.width - width) / 2`, `y = viewport.y + 16`); the sidebar position no longer affects it.
- `overlay-sync` calls `promptBounds(page.viewport)` without the sidebar side; bounds tests and `docs/architecture.md` updated.

## Files

- `src/features/passwords/shared/bounds.ts`, `bounds.test.ts`, `src/features/passwords/main/overlay-sync.ts` (modified)
- `docs/architecture.md` (modified)

## Verification

- Client: `npm run typecheck`, `npm run lint`, targeted vitest, `npx electron-vite build`, Playwright `e2e/tests/passwords.spec.ts`.
