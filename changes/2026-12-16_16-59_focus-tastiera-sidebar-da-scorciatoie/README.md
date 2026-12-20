## Change

Le scorciatoie che spostano il focus nella sidebar (campo indirizzo con ⌘T/⌘L, ricerca con ⌘F) ora portano il focus tastiera anche alla webContents della finestra principale, non solo al DOM, così i tasti non continuano ad arrivare alla pagina del tab.

## Decisions

- `shell` espone `focusMainContent()`; va chiamata nel main prima di `ctx.ui.push` per gli eventi che devono ricevere la tastiera nella sidebar.
- `navigation` può importare `shell` (aggiornati `eslint.config.mjs` e `docs/architecture.md`).

## Files

- `src/features/shell/main/index.ts` (modified)
- `src/features/navigation/main/index.ts` (modified)
- `src/features/find/main/index.ts` (modified)
- `eslint.config.mjs` (modified)
- `docs/architecture.md` (modified)
- `e2e/tests/features.spec.ts` (modified)
