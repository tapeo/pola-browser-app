## Change

Pinned tabs and essentials can now set their pinned URL from the tab context menu through Edit pinned URL…, in addition to using the current page.

## Decisions

- The edit opens the New tab panel in `pinned` mode bound to the clicked tab, not the active one; Enter saves, Esc cancels.
- Only normalized addresses are accepted; search text shows an error and is not saved.
- An open page stays where it is; an unloaded tab still on the old pinned URL moves to the new one; an unloaded tab on another page keeps its page.
- Suggestions in pinned mode list only visited pages, not queries or open tabs.
- The pinned icon is resolved with `resolveIcon`, so redirects get their final icon.

## Files

- `src/shared/common/url.ts`, `src/shared/common/url.test.ts`, `src/shared/common/types.ts` (modified)
- `src/features/spaces/main/index.ts`, `tabContextMenu.ts`, `tabContextMenu.test.ts` (modified)
- `src/features/navigation/main/index.ts`, `renderer/NewTabPanel.tsx` (modified)
- `src/features/tabs/main/manager.ts` (modified)
- `src/features/suggestions/main/matcher.ts`, `matcher.test.ts`, `index.ts`, `renderer/useSuggestions.ts` (modified)
- `src/shared/common/i18n/catalog-spaces.ts`, `src/app/renderer/newtab/newtab.css` (modified)
- `e2e/tests/pinned-url.spec.ts` (created)
- `docs/features.md` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test` and `pnpm e2e pinned-url.spec.ts` passed on the Mac.
