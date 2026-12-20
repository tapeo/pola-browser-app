## Change

The sidebar unload button on a tab row now unloads the tab instead of unloading and immediately reloading it.

## Decisions

- The `.tab-action` wrapper in `TabRow` stops click propagation: without it the click bubbled to the row `onClick` (`tabs.activate`), which re-created the view via `ensureView` right after `tabs.unload`.
- The same wrapper covers the regular-tab close button, so its click no longer triggers `tabs.activate` either.

## Files

- `src/features/spaces/renderer/SpaceTree.tsx` (modified)
- `e2e/tests/tabs.spec.ts` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm build` on the Mac.
- `e2e/tests/tabs.spec.ts` (4 passed) on the Mac, including the new regression test for clicking the unload button.
