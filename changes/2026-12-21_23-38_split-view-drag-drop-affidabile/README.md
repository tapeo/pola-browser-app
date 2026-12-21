## Change

Il drag and drop di una scheda verso l'area principale o il pannello laterale ora e' affidabile anche al primo trascinamento, il focus va sulla scheda dockata quando il pannello si apre con animazione e il resizer del pannello non puo' piu' coprire l'overlay di drop.

## Decisions

- `prepareTabDrag` (`src/features/spaces/renderer/drag.ts`) chiama `spaces.tabDragPrepare` una sola volta sul `pointerdown` di `TabRow` e `EssentialsGrid`: la view `tabdrop` viene creata e caricata prima del `dragstart`.
- `TabDrop` invoca `spaces.tabDragSync` al mount: se un drag e' gia' attivo, `tabDrop` rimanda l'evento `tab-drag` corrente, cosi' il primo load non perde le zone.
- `spaces.tabDragDrop` usa `focusDockedTabWhenReady`: il focus sulla scheda dockata avviene al primo layout change con `panelView` non nullo, differito di un `setImmediate` per battere il focus della scheda eletta, e si annulla se la scheda non e' piu' dockata o il pannello si chiude.
- `tabDrop` richiama l'overlay in cima dopo i layout change solo se un'altra view lo copre; il resizer in `src/features/side-panel/main/resizer.ts` chiama `addChildView` solo se non e' gia' in cima.
- Ripristinati `e2e/tests/tab-drop.spec.ts` (caso focus animato taggato `@window`) e `src/features/spaces/renderer/drag.test.ts`.

## Verification

- Sul client macOS: `npm run typecheck`, `npm run lint`, `npm test` (156 file, 1014 test), `npm run build`; `tab-drop.spec.ts` in background (1 passed), caso `@window` con `POLA_E2E_HEADED=1` (1 passed).

## Files

- `src/features/spaces/renderer/drag.ts` (modified)
- `src/features/spaces/renderer/drag.test.ts` (created)
- `src/features/spaces/renderer/TabRow.tsx` (modified)
- `src/features/spaces/renderer/EssentialsGrid.tsx` (modified)
- `src/features/spaces/main/tabDrop.ts` (modified)
- `src/app/renderer/tabdrop/TabDrop.tsx` (modified)
- `src/features/side-panel/main/resizer.ts` (modified)
- `e2e/harness/app.ts` (modified)
- `e2e/tests/tab-drop.spec.ts` (created)
- `docs/architecture.md` (modified)
