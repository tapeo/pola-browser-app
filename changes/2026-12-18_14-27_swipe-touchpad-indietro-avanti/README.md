## Change

Lo swipe orizzontale con due dita sul touchpad va indietro e avanti nella cronologia della tab, anche per le navigazioni same-document, senza rubare lo scorrimento orizzontale interno alle pagine.

## Decisions

- Il rilevamento vive in `src/features/navigation/preload/index.ts` (aggiunto a `src/app/preload/tab.ts`, gira in ogni frame delle tab) e in `src/features/navigation/shared/swipe.ts`: soglia 100 px, una sola navigazione per gesto, reset dopo 180 ms di inattività o cambio direzione.
- `deltaX` negativo = indietro, positivo = avanti. Prima di accumulare si controlla la catena di scorrimento sotto il puntatore (`scrollWidth/clientWidth`, `overflowX`, `scrollLeft`) e la radice: se la pagina può scorrere in quella direzione l'evento resta alla pagina; altrimenti `preventDefault` e invio su `pola:navigation:swipe`.
- `navigation/main` accetta il canale solo da un `WebContents` di tab e applica un cooldown di 500 ms per `WebContents` (evita il doppio scatto con l'inerzia dopo il cambio pagina).
- Lo swipe non è una scorciatoia modificabile: non tocca `keybindings`.
- Il test e2e (`swipeTab` in `e2e/harness/app.ts`) usa `webContents.sendInputEvent` `mouseWheel`; su macOS il DOM riceve `deltaX` di segno opposto a quello passato, quindi l'helper lo nega. Il cooldown di 500 ms richiede una pausa di 600 ms tra uno swipe e il successivo nel test.

## Files

- `src/features/navigation/shared/swipe.ts` (created)
- `src/features/navigation/shared/swipe.test.ts` (created)
- `src/features/navigation/preload/index.ts` (created)
- `src/features/navigation/main/index.ts` (modified)
- `src/app/preload/tab.ts` (modified)
- `e2e/harness/app.ts` (modified)
- `e2e/tests/tabs.spec.ts` (modified)
- `README.md` (modified)
- `docs/architecture.md` (modified)
- `changes/2026-12-18_14-27_swipe-touchpad-indietro-avanti/README.md` (created)

## Verification

- Sul Mac: `pnpm typecheck`, `pnpm lint`, `pnpm test` (94 file, 606 test), `pnpm build`, `pnpm e2e` (67 passati).
