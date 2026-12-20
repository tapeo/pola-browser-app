## Change

`Ctrl+Tab` now switches between the current tab and the last viewed tab instead of cycling to the next tab, via the new `tabs.switchRecent` command.

## Decisions

- `tabs.switchRecent` (title "Switch to last tab", scope `browser`, default `Ctrl+Tab`) targets the first valid tab in an in-memory MRU list of at most 50 ids, skipping the current tab, missing tabs/placements, and the docked side-panel tab.
- The history is recorded in `emitActive()` when the active tab changes and cleared for closed tabs in `closeTabInternal`; it is shared across spaces and not persisted across restarts.
- `tabs.next` / `tabs.prev` keep cycling order but move to `Alt+Cmd+Right` / `Alt+Cmd+Left`; `Shift+Ctrl+Tab` is no longer bound.
- `tabs.switchRecent` is excluded from auto-repeat, like before for the old `Ctrl+Tab`.
- A saved keybindings.json override that still puts `Ctrl+Tab` on `tabs.next` wins and is shown as a conflict on `tabs.switchRecent`; conflict resolution was not changed.

## Files

- `src/features/spaces/main/state.ts` (modified)
- `src/features/spaces/main/index.ts` (modified)
- `src/features/keybindings/main/index.ts` (modified)
- `src/features/spaces/main/state.test.ts` (modified)
- `src/features/keybindings/shared/keys.test.ts` (modified)
- `docs/keybindings.md` (modified)
- `changes/2026-12-17_09-33_ctrl-tab-ultima-tab/README.md` (created)

## Verification

- `pnpm test` and `pnpm typecheck` (see report).
