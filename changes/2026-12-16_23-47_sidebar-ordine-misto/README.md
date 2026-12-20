## Change

La sidebar ordina insieme cartelle e tab pinnate alla radice; lo slice `spaces` passa alla versione 3 con migrazione.

## Decisions

- `rootItems` ordina per `order`, poi cartella prima di tab, poi id. Vecchi dati: tab pinnate radice con `order = cartelle + posizione`.
- `Folder.parentId` e `Placement.order` alla radice condividono la stessa numerazione; dentro le cartelle restano cartelle figlie prima delle tab proprie.
- Drag e menu contestuale spostano cartelle e tab nello stesso ordine radice; una cartella nuova alla radice va in fondo, o prende il posto della tab pinnata da cui nasce.
- Cancellare una cartella radice mette al suo posto prima le figlie promosse, poi le tab dirette.

## Files

- `src/features/spaces/shared/rootOrder.ts` (created)
- `src/features/spaces/main/state.ts` (modified)
- `src/features/spaces/main/folderState.ts` (modified)
- `src/features/spaces/main/index.ts` (modified)
- `src/features/spaces/renderer/SpaceTree.tsx` (modified)
- `src/features/spaces/renderer/pinnedDrop.ts` (modified)
- `src/features/spaces/shared/sidebarLines.ts` (modified)
- `src/features/spaces/shared/sidebarDrop.ts` (modified)
- `src/features/spaces/shared/folderMove.ts` (modified)
- Test aggiornati: `src/features/spaces/main/state.test.ts`, `folderState.test.ts`, `src/features/spaces/shared/sidebarLines.test.ts`, `sidebarDrop.test.ts`.
