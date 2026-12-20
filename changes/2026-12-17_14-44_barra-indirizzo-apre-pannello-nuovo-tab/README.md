# Barra indirizzo della sidebar apre il pannello New tab

## Change

Unificato l'accesso all'indirizzo: cliccare la barra degli indirizzi della sidebar, o premere ⌘L, apre lo stesso pannello New tab di ⌘T; rimossa la modifica in line nella sidebar.

## Decisions

- **`UrlBar` sola visualizzazione**: mostra l'URL del tab attivo in un campo `readOnly`; clic, Invio o Spazio invocano `navigation.focusUrl`. Rimossi stato di editing, suggerimenti, `navigation.navigate`, l'evento `focus-url` e il caso `profile-menu-closed` nella sidebar. Il chip profilo resta (`Reopen this tab in another profile`); senza tab attivo resta il placeholder e nessun chip.
- **`navigation.focusUrl` (⌘L)**: apre il pannello New tab; se è già aperto lo rifocalizza senza chiuderlo. `tabs.new` (⌘T) continua ad aprirlo o chiuderlo. `navigation.navigate` è stato eliminato: l'unico invio è `navigation.openInSpace` dal pannello, che emette `navigation.submitted`.
- **Suggerimenti**: restano solo nel pannello New tab (dropdown `#new-tab-suggestions`); rimosso `#url-bar-suggestions`.
- **Test e2e**: le navigazioni sul tab corrente nei test favicon e pinned tab usano `execInTab` (`location.href`) invece del campo indirizzo; il test focus verifica che ⌘L apra il pannello e sposti il focus sul suo webContents; i test suggerimenti della sidebar sono stati sostituiti dal flusso del pannello (apertura da clic sulla barra, visita suggerita e switch a tab esistente).
- **Docs**: README, `docs/keybindings.md` e `docs/architecture.md` aggiornati: ⌘T/⌘L/clic sulla barra aprono il pannello, suggerimenti solo lì.

## Files

- `src/features/navigation/renderer/UrlBar.tsx` (modified)
- `src/features/navigation/main/index.ts` (modified)
- `e2e/tests/suggestions.spec.ts` (modified)
- `e2e/tests/tabs.spec.ts` (modified)
- `e2e/tests/features.spec.ts` (modified)
- `e2e/tests/profiles.spec.ts` (modified)
- `README.md` (modified)
- `docs/keybindings.md` (modified)
- `docs/architecture.md` (modified)

## Verification

Da eseguire sul Mac: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` e `pnpm e2e` (almeno `newtab.spec.ts`, `suggestions.spec.ts`, `tabs.spec.ts`, `features.spec.ts -g "focus:"`, `profiles.spec.ts`).

Proposta di commit: `refactor(navigation): open new tab panel from sidebar address field`
