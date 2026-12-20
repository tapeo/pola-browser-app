## Change

Il pannello New tab non "traballa" più all'apertura con ⌘T: l'animazione d'ingresso parte da uno stato invisibile invece di far lampeggiare la card già a piena opacità.

## Decisions

- La view viene mostrata dal main process prima che il renderer riceva `newTab.open = true`; quindi `.new-tab-panel` parte da `opacity: 0` e `is-open` usa `animation: new-tab-in ... both`. Rimuovere l'opacità di base o il `both` reintroduce il lampo iniziale.
- Eliminato `scale(0.99)` dalla keyframe: il ridimensionamento del layer rasterizzava di nuovo il testo e contribuiva al tremolio. Resta solo `opacity` + `translateY(-4px)`.

## Files

- `src/app/renderer/newtab/newtab.css` (modified)

## Verification

- Sul Mac: `e2e/tests/newtab.spec.ts` (2 passed). Non verificato a vista l'effetto esatto a schermo.
