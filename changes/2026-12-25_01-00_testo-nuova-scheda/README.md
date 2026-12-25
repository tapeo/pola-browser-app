## Change

Text typed, or an address confirmed with Enter, right after opening a new tab is no longer lost.

## Decisions

- the panel cleared its field in an effect that ran after the panel was already on screen; it is now a layout effect
- on a fresh opening the field is not cleared again (closing already empties it) and the typed text is not selected
- `submitNewTabPanel` stays as it is: a wait there would hide the problem
- the typing test spaces the keys by 10 ms: with no gap they all arrived after the clear and the test passed on the old code (10 ms failed 10 of 10)

## Files

- `src/features/navigation/renderer/NewTabPanel.tsx`, `e2e/tests/newtab.spec.ts` (modified)
