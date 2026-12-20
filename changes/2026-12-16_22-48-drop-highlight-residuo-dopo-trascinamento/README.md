## Change

Trascinando un tab regular su un tab pinnato restava l'outline tratteggiato della sezione regular vuota (`drop-section`), perché `sectionOver` non veniva mai azzerato al drop su una riga o alla fine del drag.

## Decisions

- `SpaceTree` si iscrive a `subscribeDragging`: quando non c'è più un drag attivo azzera `dropTarget`, `folderDropTarget` e `sectionOver`.
- Ogni handler di drop azzera subito lo stato di drag (`setDraggingTab(null)` / `setDraggingFolder(null)`) prima di invocare il move, così la pulizia non dipende da `dragend` (che non arriva se la riga sorgente viene smontata dopo lo spostamento).
- Coperti `SpaceTree` (`dropTo`, `dropAtEnd`), `FolderItem` (`dropTabAtEnd`, `dropFolder`) ed `EssentialsGrid` (`dropOn`).

## Files

- `src/features/spaces/renderer/SpaceTree.tsx` (modified)
- `src/features/spaces/renderer/FolderItem.tsx` (modified)
- `src/features/spaces/renderer/EssentialsGrid.tsx` (modified)
- `e2e/tests/features.spec.ts` (modified)

## Verification

- In attesa: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`, `pnpm e2e e2e/tests/features.spec.ts` sul Mac.
