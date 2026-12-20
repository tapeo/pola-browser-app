## Change

Closing and reopening the side panel with `sidePanel.toggle` now keeps the tab selected in the panel, instead of undocking it and returning to the panel's own page.

## Decisions

- `sidePanel.setOpen(false)` no longer calls `tabs.returnFromPanel`; the docked tab stays in `TabManager.dockedTabId` while hidden by the closed panel's `panelView` layout.
- Undocking while closing the panel still happens through `sidePanel.home`, `tabs.returnFromPanel`, activating the docked tab, or closing/unloading it.
- Docked state remains runtime only: closing the panel keeps it, restarting the app does not.

## Files

- `src/features/side-panel/main/index.ts` (modified)
- `docs/architecture.md` (modified)
- `e2e/tests/profiles.spec.ts` (modified)
