## Change

Con il campo vuoto il New tab panel elenca le altre tab aperte, dalla più recente, così ⌘T e ↓/Invio cambiano tab senza scrivere.

## Decisions

- La lista si costruisce nel renderer da `ViewState` (`openTabSuggestions` in `navigation/renderer/openTabs.ts`), senza nuove IPC: tutte le tab con placement tranne `activeTabId`, essentials comprese (con `spaceId: null`, `inActiveSpace: true` come nei candidati del matcher), tab scaricate comprese.
- Ordine: `lastActiveAt` decrescente; le tab mai attivate (`lastActiveAt <= 0`) in fondo per `placement.order`. Massimo `MAX_SUGGESTIONS` (6) righe, nessuno scroll.
- Compare solo con pannello aperto, modalità `new`, campo vuoto, menu profilo chiuso, `settings.suggestionsEnabled !== false` e almeno una tab. In modalità edit (⌘L) non compare mai.
- Le due liste si escludono: con testo non vuoto valgono i suggerimenti (`new-tab-suggestions`), con campo vuoto la lista delle tab (`new-tab-open-tabs`, `aria-labelledby` sull'intestazione "Open tabs"). Nessuna voce preselezionata; ↓/↑ con `moveSuggestionSelection`, Invio attiva la tab corrente della lista.
- Le righe riusano `SuggestionList` e `TabSuggestion`; le tab scaricate hanno `data-unloaded="true"` (favicon e titolo attenuati) e `, unloaded` nell'aria-label. Le righe restano quelle dei suggerimenti (badge "Switch" nello space attivo, emoji e nome dello space altrove).

## Files

- `src/features/navigation/renderer/openTabs.ts` (created)
- `src/features/navigation/renderer/openTabs.test.ts` (created)
- `src/features/navigation/renderer/NewTabPanel.tsx` (modified)
- `src/features/suggestions/renderer/SuggestionList.tsx` (modified)
- `src/features/suggestions/renderer/suggestions.css` (modified)
- `src/app/renderer/newtab/newtab.css` (modified)
- `e2e/tests/newtab.spec.ts` (modified)
- `README.md` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (47 file, 294 test, incluso `openTabs.test.ts`).
- `pnpm build` e `pnpm e2e e2e/tests/newtab.spec.ts` sul client: 4 test passati, compreso `new tab: the empty panel lists open tabs, switches with the keyboard and yields to typing`.
- `e2e/tests/suggestions.spec.ts`: 3 test falliscono già sul HEAD (ArrowDown+Enter nella stessa esecuzione non aggiorna la selezione), non tocca questa modifica.
