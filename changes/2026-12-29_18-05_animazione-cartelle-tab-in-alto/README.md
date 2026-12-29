## Change

Le cartelle nei tab in alto si aprono e chiudono con l'animazione orizzontale in stile Chrome: ogni tab si allarga o si stringe, niente tenda.

## Decisions

- `FolderBody` resta solo verticale (versione committata), niente regole orizzontali ne' `.top-folder`.
- `TopBar` disegna la lista piatta `sidebarLines` con tutte le cartelle aperte e marca `data-collapsed` gli elementi che mancano da `sidebarLines` calcolato con lo stato reale (il tab attivo di una cartella chiusa resta visibile e scorre accanto all'etichetta). `FolderChip` e `StripTab` ricevono `collapsed`; `FolderChip` usa la cartella reale per `data-open` e, se chiusa, mostra il numero di tab nascosti (`hiddenCount`, calcolato da `TopBar` su `fullLines` escludendo il tab attivo) al posto della freccia.
- Animazione solo CSS in `topbar.css`: `.strip-tabs-inner { interpolate-size: allow-keywords }`, transizione `width`/`min-width`/`padding`/`margin`/`opacity`/`visibility` con `var(--duration-medium) cubic-bezier(0.333, 0.667, 0.667, 1)`; `data-collapsed` porta width/min-width a 0, padding-inline 0, margine negativo del gap, opacity 0 e visibility hidden. Titolo del tab con sfumatura a destra invece di ellipsis.
- `TabStrip`: `countHidden` ignora i tab `data-collapsed`; `ResizeObserver` di viewport e contenuto attende 80 ms dopo l'ultimo ridimensionamento prima di ricalcolare `+N` e sfumature (scroll e primo render immediati).
- Test e2e aggiornati con `:not([data-collapsed])` nei conteggi.

## Files

- `src/features/spaces/renderer/FolderBody.tsx` (ripristinato dalla versione committata), `FolderChip.tsx`, `StripTab.tsx`, `TabStrip.tsx`, `index.ts` (modified)
- `src/app/renderer/sidebar/TopBar.tsx`, `topbar.css` (modified)
- `e2e/tests/top-tabs-panel.spec.ts` (modified)
- `docs/features.md`, `docs/architecture.md` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm build` e `pnpm exec playwright test -c e2e/playwright.config.ts tests/top-tabs-panel.spec.ts` (3 test) passano.
