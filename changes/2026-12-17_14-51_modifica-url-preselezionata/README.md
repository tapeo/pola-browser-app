# Modifica URL dal pannello con URL preselezionato

## Change

Clic sulla barra indirizzi o ⌘L apre il pannello in modalità modifica con l'URL del tab attivo già nel campo e selezionato; Invio naviga il tab corrente invece di crearne uno nuovo. ⌘T resta in modalità nuovo tab.

## Decisions

- **`ViewState.newTab`**: ora `{ open, mode: 'new' | 'edit', url, requestId }`; `openNewTabPanel(mode)` imposta modalità e URL iniziale e incrementa `requestId` a ogni modifica o riapertura in edit. `tabs.new` apre/chiude in `new`; `navigation.focusUrl` apre/rifocalizza in `edit` con `record.url` del tab attivo; senza tab attivo ricade su `new`. Chiudendo il pannello torna a `mode: 'new'`, `url: ''`.
- **`NewTabPanel`**: in `edit` precompila `value` con `newTab.url`, seleziona tutto il testo (`input.select()` in rAF) e usa il profilo del tab attivo per i suggerimenti; i suggerimenti compaiono solo dopo una modifica (`dirty`), non all'apertura. Invio, query e URL suggeriti chiamano `navigation.navigate` sul tab attivo; il chip "Open in" e il badge "New tab" sono nascosti in modifica, il piè di pagina mostra solo i suggerimenti di invio (`Go`) e chiusura; `aria-label` del dialogo e del campo diventa `Edit address`.
- **`navigation.navigate`**: ripristinato per la modalità modifica: `manager.openUrl` sul tab attivo, emette `navigation.submitted` con `rawInput`/`inputKind`, chiude il pannello e focalizza il webContents del tab.
- **Test e2e**: `newtab.spec.ts` verifica clic sulla barra, modalità `edit`, URL precompilato e selezione completa, chip profilo nascosto e Invio che naviga il tab corrente; `suggestions.spec.ts` aggiornato al flusso di modifica (una sola tab, stesso `tabId`); il test focus controlla `newTab.mode === 'edit'`.

## Files

- `src/shared/common/types.ts` (modified)
- `src/features/navigation/main/index.ts` (modified)
- `src/features/navigation/renderer/NewTabPanel.tsx` (modified)
- `src/app/renderer/newtab/newtab.css` (modified)
- `e2e/tests/newtab.spec.ts` (modified)
- `e2e/tests/suggestions.spec.ts` (modified)
- `e2e/tests/features.spec.ts` (modified)
- `README.md` (modified)
- `docs/keybindings.md` (modified)
- `docs/architecture.md` (modified)

## Verification

Non eseguita su richiesta. Da fare sul Mac: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` e `pnpm e2e` per `newtab.spec.ts`, `suggestions.spec.ts`, `features.spec.ts -g "focus:"`.

Proposta di commit: `feat(navigation): prefill and select current URL when editing from the address field`
