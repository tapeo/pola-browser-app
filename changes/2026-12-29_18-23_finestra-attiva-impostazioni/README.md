## Change

Le finestre ausiliarie (Impostazioni, Download) leggono lo stato della finestra del browser usata per ultima, la stessa su cui agiscono i comandi, e l'elenco si aggiorna quando la finestra attiva cambia o si chiude.

## Decisions

- `buildViewStateForWindow` prende `dataWindow(windowId)`; in `buildViewFor` (`bootstrap.ts`) una finestra del browser usa il proprio id, una ausiliaria `getLastFocusedWindow()`, mentre `isLive` resta sulla finestra reale. Senza data window costruisce senza contesto.
- `shell/main` notifica la vista con `setLastFocusedWindowId` su creazione, focus e chiusura della finestra attiva; la chiusura notifica sempre perche' cambia lo stato globale della vista e l'ultima finestra usata.
- Il fallback di `getLastFocusedWindow()` resta la finestra principale quando l'ultima usata non esiste piu'.

## Files

- `src/app/main/view-state.ts`, `src/app/main/view-state.test.ts`, `src/app/main/bootstrap.ts` (modified)
- `src/features/shell/main/index.ts` (modified)
