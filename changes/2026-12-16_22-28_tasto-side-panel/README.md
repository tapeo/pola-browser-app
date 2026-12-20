## Change

The sidebar's top row has a button that opens and closes the right-hand side panel, so the ⇧⌘E shortcut is no longer the only way.

## Decisions

- Toggles `sidePanel.toggle` (the right panel), not the left Nido sidebar: that is the one with a shortcut.
- Button sits at the far right of the `.nav-row`, after `<BrowserActions/>`: back · forward · reload · spacer · extension icons · panel toggle. Always visible, even with no fixed URL (the panel falls back to the search home).
- Single icon `panelRight` (lucide `PanelRight`) in both states; open/closed is shown by `active={view.panel.open}` (accent colour), like `DownloadsButton`.
- `label="Side panel"`, `title="Side panel (⇧⌘E)"` (hardcoded hint, like the other footer buttons).
- `.nav-panel-toggle { flex-shrink: 0 }` so many extension icons shrink `.browser-actions` instead of pushing the toggle out.
- Panel header close (X) unchanged; hiding the left sidebar is a separate feature (would need `sidebarHidden` state, a command and a way back once hidden).

## Files

- `src/shared/renderer/ui/Icon.tsx` (modified)
- `src/app/renderer/sidebar/Sidebar.tsx` (modified)
- `src/app/renderer/sidebar/sidebar.css` (modified)
- `README.md` (modified)
- `e2e/tests/profiles.spec.ts` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (37 passed), `pnpm build`.
- E2E ("side panel: toggle without reloading…" now also clicks the button twice) written but not run here: this Linux host lacks GTK (`libgtk-3.so.0`), so Electron does not start.
