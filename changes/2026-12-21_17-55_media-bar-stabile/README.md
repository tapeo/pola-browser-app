## Change

La barra multimediale in basso nella sidebar dipendeva dal suono e da una finestra di freschezza di 15 secondi, quindi appariva e spariva a caso; ora segue lo stato di riproduzione ed è stabile. Il tasto di chiusura nasconde solo il banner, senza mettere in pausa i media né chiudere la scheda.

## Decisions

- La selezione pura vive in `src/features/media/main/selection.ts`: se esiste uno stato media per la scheda si guarda `playing` (anche muto o silenzioso), altrimenti si ricade su `audible`; niente più scadenza a 15 secondi.
- Ogni riproduzione ha `playingSince` (o `audibleSince`): report periodici e variazioni di `audible` non fanno sparire la barra né cambiano scheda; una riproduzione nuova più recente prende il posto.
- `media.dismiss` registra in `dismissedPlaybacks` lo `playingSince` corrente e non invia `pause` al frame: la stessa riproduzione resta nascosta, una successiva può riapparire; la navigazione principale azzera gli stati media della scheda.
- `dismissedTabs` non viene più cancellato da `tab.audible-changed` o dall'unmute.

## Files

- `src/features/media/main/index.ts` (modified)
- `src/features/media/main/selection.ts` (created)
- `src/features/media/main/selection.test.ts` (created)
- `src/features/media/preload/shim.ts` (modified)
- `e2e/tests/features.spec.ts` (modified)
- `docs/architecture.md`, `README.md` (modified)

## Verification

- `pnpm test src/features/media/main/selection.test.ts`
- `pnpm typecheck`
