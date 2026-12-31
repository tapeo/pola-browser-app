## Change

In the New tab panel, pressing Tab on a selected suggestion writes it into the address field instead of moving focus, so Enter can open or switch with the completed text.

## Decisions

- Plain Tab only (`!shiftKey && !ctrlKey && !altKey && !metaKey`); without a selected row, Shift+Tab or Tab with modifiers, focus moves as before.
- Works for both lists (open tabs with empty field, suggestions while typing) and the same panel is used for edit and pinned modes.
- `suggestionText(item)` in `navigation/renderer/suggestionText.ts`: query suggestions return the query; visited/tab suggestions keep `displayUrl` only when `resolveAddress(displayUrl) === item.url`, otherwise the full `item.url`, so `https` becomes the short form, `http` stays full and matcher text still matches after completion.
- Tab clears the active selection (`setActiveSelection(-1)`) immediately so a quick Enter submits the new field value instead of the old selected row; `setDirty(true)` restarts suggestions when completing from the open-tabs list.
- E2E synthetic keydown events need `cancelable: true` to verify `preventDefault`; dispatch Tab and Enter in separate tasks so React applies the controlled field update between them.

## Files

- `src/features/navigation/renderer/NewTabPanel.tsx` (modified)
- `src/features/navigation/renderer/suggestionText.ts` (created)
- `src/features/navigation/renderer/suggestionText.test.ts` (created)
- `docs/features.md` (modified)
- `e2e/tests/newtab.spec.ts` (modified)
- `e2e/tests/suggestions.spec.ts` (modified)

## Verification

On the client: `pnpm typecheck`, `pnpm lint`, `pnpm test` (1389 passed), `pnpm build`, `pnpm e2e e2e/tests/newtab.spec.ts e2e/tests/suggestions.spec.ts` (11 passed).
