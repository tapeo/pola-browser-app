## Change

Swipe tra gli spazi con la rotella del mouse (shift+scroll orizzontale) fluido come Zen: uno scatto un cambio animato, riconosciuto da `wheelDeltaX` invece che dalla soglia in pixel.

## Decisions

- Riconoscimento rotella in `spaceSwipe.ts` (`isWheelWheelSample`): al primo evento del gesto è rotella se `deltaMode !== 0` o `wheelDeltaX` è multiplo di 120 (anche 0, con `deltaX` diverso da 0); lo stato resta fisso fino alla pausa. Se poi arriva un valore non multiplo di 120 era un touchpad: `ignoreRest` scarta il resto del gesto fino alla pausa. In `SpacePager` Shift con `deltaX` 0 mappa `deltaY`→`deltaX` e `wheelDeltaY`→`wheelDeltaX` (accesso legacy via cast perché il lib.dom non espone più `wheelDeltaX`).
- Uno scatto, un cambio: in modalità rotella il trigger parte al primo evento orizzontale senza soglia (né 8 px né 40 px) e senza offset parziale; `settlesInStep` non usa la soglia per `state.wheel`. Il resto del gesto rotella è ignorato (`handleDiscarding` non accetta nuovi gesti quando `previous.wheel`) fino alla pausa; riduci movimento mantiene la soglia 40 px per il touchpad e rende ogni cambio istantaneo.
- Anche la rotella usa l'animazione: `startTransition` monta il pannello vicino con `flushSync(() => setPanes([from, to]))` quando manca, poi anima entrambi con 250 ms e `cubic-bezier(0.32, 0.72, 0, 1)` (`SWIPE_MOTION_MS`/`SWIPE_EASING`, non più `--duration-medium`/`--ease-swift`); riduci movimento salta l'animazione.
- Cooldown rotella di 250 ms (`SWIPE_WHEEL_COOLDOWN_MS`, `wheelReadyAtRef` nel pager): gli scatti successivi sono ignorati con `preventDefault` durante transizione o cooldown, poi la rotella continua a girare e passa allo Space seguente; ai bordi non succede nulla.
- Durante una transizione gli eventi rotella, verticali e d'inerzia non chiamano `completeTransition` (prima ogni `wheel` la troncava): solo un nuovo gesto orizzontale del touchpad con vista già cambiata la interrompe (`startsSpaceSwipe`). `completeTransition` non azzera più lo stato `discarding` del touchpad (l'inerzia di un lancio forte non può avviare un secondo cambio); lo azzera solo se `swipeRef.current.wheel`, e la rotella ha comunque il cooldown.
- I gesti touchpad e il resto del comportamento restano invariati; `SpacePager` passa a `feedSpaceSwipe` l'input completo (`wheelDeltaX`, `reducedMotion`) invece di `step`/`isDiscreteWheelEvent`.

## Files

- `src/features/spaces/shared/spaceSwipe.ts` (modified)
- `src/features/spaces/shared/spaceSwipe.test.ts` (modified)
- `src/features/spaces/renderer/SpacePager.tsx` (modified)
- `e2e/tests/space-swipe.spec.ts` (modified)
- `docs/features.md`, `docs/architecture.md` (modified)

## Verification

- `pnpm typecheck`, `npx eslint` sui file toccati, `npx vitest run src/features/spaces` (137 test).
- `pnpm build` e `npx playwright test -c e2e/playwright.config.ts space-swipe` (11 test, con `wheelDeltaX` esplicito negli eventi sintetici). Manca la prova con il mouse reale dell'utente per confermare la scala di `wheelDeltaX` su Retina e la fluidità percepita.
