## Change

The side panel header (home, back, reload, close, resizer) and the layout insets disappeared once the panel fell back to the search engine home with an empty fixed URL. Renderers now key visibility off `panel.open`, since an open panel always has a page (fixed URL or search engine home).

## Decisions

- Do not gate panel chrome or layout insets on `view.panel.url`: it is the optional fixed URL, empty when the search engine home is used.
- `view.panel.url` stays the raw user setting (Settings still edits it directly).

## Files

- `src/features/side-panel/renderer/PanelHeader.tsx` (modified)
- `src/app/renderer/sidebar/Sidebar.tsx` (modified)
- `src/features/find/renderer/FindBar.tsx` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (24 passed)
