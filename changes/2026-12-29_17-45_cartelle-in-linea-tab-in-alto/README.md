## Change

Le cartelle nei tab in alto si espandono in linea nella barra come nella sidebar; il pannello resta solo per la lista "+N".

## Decisions

- `TopBar` usa `sidebarLines(view, spaceId)` (lista piatta, stesso ordine e stesso campo `collapsed` della sidebar): un'etichetta per le cartelle, icona per i fissati di primo livello, `StripTab` per i tab delle cartelle e per il tab attivo di una cartella chiusa; sottocartelle e contenuto si aprono in linea con `spaces.toggleFolder`.
- `FolderChip` non apre più pannelli e non gestisce il rilascio; clic = toggle, `data-open` segue `collapsed`, niente icona del tab attivo (arriva da `sidebarLines`). La rinomina vale per qualunque cartella visibile.
- `TabStrip` accoglie i figli nell'unica area scorrevole (insieme ai tab regolari): rotella, sfumature, "+N" e selezione animata restano quelli; `resolvePinnedDropPlan` accetta `axis: 'vertical' | 'horizontal'` e misura left/right, `dropMarkClass`/`dropMarkStyle` segnano i rilasci, `tabs.moveTab`/`spaces.moveFolder` applicano il piano.
- `tabAction(kind, loaded)` in `tabAction.ts` condivide la regola ×/`tabs.close` per i regolari e −/`tabs.unload` per i fissati caricati (spazio vuoto se non caricati); usata da `TabRow`, `StripTab` e `TabPanelPage`.
- `TabPanelPage` ha solo la modalità elenco per "+N" (`ViewState.tabSpanel` = `{ open, spaceId, anchor }`); rimossi `spaces.folderMenu`, `openFolderPanel` e i campi rinomina/nuova cartella nel pannello.

## Files

- `src/features/spaces/shared/sidebarDrop.ts`, `src/features/spaces/renderer/pinnedDrop.ts`, `TabRow.tsx`, `tabAction.ts` (created), `FolderChip.tsx`, `StripTab.tsx`, `TabStrip.tsx`, `index.ts` (modified)
- `src/app/renderer/sidebar/TopBar.tsx`, `topbar.css` (modified)
- `src/features/spaces/main/index.ts`, `tabSpanel.ts`, `src/shared/common/types.ts` (modified)
- `src/app/renderer/tabspanel/TabPanelPage.tsx` (modified)
- `e2e/tests/top-tabs-panel.spec.ts` (modified)
- `docs/features.md`, `docs/architecture.md` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm build` pass; `pnpm exec playwright test -c e2e/playwright.config.ts tests/top-tabs-panel.spec.ts` passes (3 test: cartelle in linea con tab attivo visibile da chiusa, larghezze fisse, pannello +N).
- Unit: `selectionMotion.test.ts` e test dei temi/hook passano; resta il fallimento noto di `no-raw-px.test.ts` per i `0px` in `sidebar.css`.
