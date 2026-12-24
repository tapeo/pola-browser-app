## Change

Con un tema che mette la sidebar a destra Pola non si avviava più: l'anteprima link chiedeva il gestore tab durante il caricamento del tema e l'avvio falliva con `TabManager not initialized`.

## Decisions

- Il tema selezionato è applicato in `store.load()`, prima che esistano finestre e gestori tab.
- I listener di `layout.onChange` usano `getTabManagerForWindow` ed escono se manca, mai `getTabManager()`.
- Un errore in avvio chiude Pola con codice 0, senza messaggio né crash report.

## Files

- `src/features/link-preview/main/index.ts` (modified)
- `e2e/tests/themes.spec.ts` (modified)
