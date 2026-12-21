## Change

Nella ricerca del new tab i tab della sidebar sono separati dai suggerimenti di cronologia e ricerche; i tab unloaded non vengono più sbiaditi nei suggerimenti.

## Decisions

- **Ordine e sezioni**: i tab della sidebar (essential, pinned, normali) stanno sempre sopra; etichette `Sidebar` e `Suggestions` solo quando pertinenti, con `role="group"` per gli screen reader. A campo vuoto l'etichetta è `Sidebar` al posto di `Open tabs`.
- **Limite**: massimo 6 righe; al massimo 3 tab se i suggerimenti riempiono le altre 3 righe, altrimenti i tab riempiono lo spazio rimanente. Se il limite esclude un tab, la sua voce di cronologia può ricomparire tra i suggerimenti.
- **Badge e stato unloaded**: rimossa la badge `Switch` dalle righe (resta quella dello space e l'hint `Switch` nel footer quando si seleziona un tab); rimosso il dimming opacity 0.5 dei tab unloaded, mantenendo `, unloaded` nell'aria-label.
- **Testi**: impostazioni aggiornate a `Sidebar tabs, local visits and searches, per profile`.

## Files

- `src/features/suggestions/main/matcher.ts` (modified)
- `src/features/suggestions/main/tabMatcher.test.ts` (modified)
- `src/features/suggestions/renderer/SuggestionList.tsx` (modified)
- `src/features/suggestions/renderer/suggestions.css` (modified)
- `src/features/navigation/renderer/NewTabPanel.tsx` (modified)
- `src/app/renderer/settings/Settings.tsx` (modified)
- `e2e/tests/newtab.spec.ts` (modified)
- `changes/2026-12-21_10-34_suggestion-sections/README.md` (created)

## Verification

Sul client: `tsc` node+web, `eslint` sui file toccati, `vitest` su `src/features/suggestions` (36 test), build e 7 test e2e (`newtab.spec.ts`, `suggestions.spec.ts`) passati.
