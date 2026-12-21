## Change

La barra multimediale ora segue una sessione per scheda come Zen Browser: appare dopo circa 1 secondo di riproduzione con suono, resta in pausa e tra i brani, ignora i media sotto i 3 secondi e i video muti in autoplay, si nasconde in PiP/fullscreen e per 500 ms dopo il cambio scheda, e non usa copertine remote nelle schede private. Il tasto di chiusura nasconde solo il banner per l'intera sessione.

## Decisions

- Lo shim segnala in più `hasElement`, `hasMedia`, `sound`, `duration`, `pictureInPicture`; la durata finita `> 0 && <= 3` s esclude l'apertura della sessione, mentre `null` (dirette) passa.
- `src/features/media/main/index.ts` gestisce `sessions`: apertura dopo 1000 ms se `tabPlayingWithSound` e `playbackCanOpenSession` restano veri, chiusura dopo 3000 ms di media scomparso (`tabKeepsSession` falso), reset su navigazione principale, crash, chiusura o scaricamento.
- `MediaSessionSnapshot` in `selection.ts` espone `dismissed`, `activityAt` e `visibleAfter`; `selectMediaBarTab` tiene la barra anche in pausa, sceglie la sessione con `activityAt` più recente e salta scheda attiva, PiP, sessioni chiuse e ritardo di 500 ms.
- `media.dismiss` marca `dismissed = true` sulla sessione e non invia `pause`: la riproduzione continua e la sessione chiusa non riappare finché i media non vengono rimossi/navigati/chiusi.
- In `getMediaBarView` l'artwork è vuoto se `isPrivateProfileId(record.profileId)`; in fullscreen (`ctx.layout.compute().htmlFullScreen`) la barra è nascosta.
- I test E2E usano un tono di 8 s (prima 2 s, ora escluso) e verificano barra in pausa, dismiss persistente, video muto che non apre la barra.

## Files

- `src/features/media/main/index.ts` (modified)
- `src/features/media/main/selection.ts` (modified)
- `src/features/media/main/selection.test.ts` (modified)
- `src/features/media/preload/shim.ts`, `src/features/media/preload/index.ts` (modified)
- `e2e/tests/features.spec.ts`, `e2e/harness/server.ts`, `e2e/screenshots.mjs` (modified)
- `docs/architecture.md`, `README.md` (modified)

## Verification

- `pnpm test src/features/media/main/selection.test.ts`
- `pnpm typecheck`, `pnpm lint`
