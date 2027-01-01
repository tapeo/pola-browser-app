## Change

L'overscroll elastico del touchpad non resta più appeso: rilascio anticipato al bordo quando l'inerzia rallenta, rientro garantito anche con eventi in ritardo e rientro non interrompibile dall'inerzia.

## Decisions

- In `spaceSwipe.ts`, in `settleFollowing` (solo fase `following`, modalità non a scatto, direzione senza Space) si misura la velocità con segno sugli ultimi 64 ms (`edgeSwipeVelocity`, almeno 32 ms di campioni) e si tiene il picco in `state.edgePeak`: se il picco è ≥ 0,3 px/ms e la velocità scende sotto il 70% del picco, si passa a `discarding` senza trigger con `edgeBounce: true`. `edgePeak` si azzera quando la direzione è permessa o distance è 0. `edgeBounce` blocca la crescita nello stesso verso in `newGestureWanted`: servono pausa o inversione. Fuori dal bordo non si applica (rallentare con le dita è voluto) e i 120 ms restano invariati.
- In `SpacePager.tsx`, dopo `feedSpaceSwipe`, se si passa da `following` a `discarding` senza trigger e non è modalità a scatto si chiama sempre `settleToRest(offsetRef.current, true)`: copre il rilascio anticipato al bordo e il caso di un evento arrivato dopo i 120 ms ma prima del timer (`releaseIfExpired`), che prima lasciava la lista ferma sull'offset.
- `settleToRest` non azzera più `swipeRef` in `finish`: lo stato `discarding`/`edgeBounce` resta, quindi l'inerzia residua continua a essere scartata. Durante il rientro gli eventi touchpad passano a `feedSpaceSwipe` e l'animazione viene chiusa (e il gesto prosegue con `applyFollowing`) solo se il nuovo stato è `following`, cioè dopo 8 px di gesto vero; il ramo rotella è invariato.
- `onWheel` usa `event.timeStamp` invece di `performance.now()` per il tempo del gesto (cooldown rotella compreso), così gli eventi in coda dopo un blocco del renderer non sembrano una pausa; `wheelDeltaX`/`wheelDeltaY` restano letti via cast legacy.
- L'helper `applyFollowing` centralizza `scheduleRelease`, montaggio del pannello vicino e `applyOffset` per il ramo normale e per il gesto nato durante il rientro.

## Files

- `src/features/spaces/shared/spaceSwipe.ts` (modified)
- `src/features/spaces/shared/spaceSwipe.test.ts` (modified)
- `src/features/spaces/renderer/SpacePager.tsx` (modified)
- `e2e/tests/space-swipe.spec.ts` (modified)
- `docs/features.md`, `docs/architecture.md` (modified)

## Verification

- `pnpm typecheck`, `npx eslint` sui file toccati, `npx vitest run src/features/spaces` (41 test per `spaceSwipe`, 14 file / 141 test).
- `pnpm build` e `npx playwright test -c e2e/playwright.config.ts space-swipe` (13 test: nuovi inerzia lunga al bordo ed evento in ritardo oltre i 120 ms; rotella invariata).
- Da tarare sul touchpad vero: rapporto 70% (60% se molla mentre tiri, 80% se lento), e se invertendo durante il rientro si vede uno scatto, far partire il nuovo gesto dalla posizione visibile invece che da zero.
