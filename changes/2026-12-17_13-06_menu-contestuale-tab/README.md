## Change

Il menu contestuale delle schede è diviso in quattro gruppi con ordine fisso e voci uguali per tipo di scheda, e lo stesso menu ora si apre col clic destro anche sui cerchi Essentials.

## Decisions

- Menu estratto in `tabContextMenu.ts` con `buildTabMenuItems(input)`: funzione pura senza import di Electron, ritorna descrittori (separatore, comando, radio, sottomenu, cartella) che `index.ts` converte in `MenuItemConstructorOptions`; `showTabContextMenu` legge lo stato e chiama `runContextCommand` o `startNewFolderFromTab`.
- Gruppi: A URL pinnato (solo pinned ed essential: Reset to pinned URL, Use current page as pinned URL), B scheda (Mute/Unmute l'uno con l'altro, Picture-in-Picture, Change profile, Reload icon), C posizione (slot 1 `Pin to space`/`Unpin`/`Pin to space`, slot 2 `Add to essentials`/`Remove from essentials`, poi `Move to space` e `Move to new folder` solo per pinned e regular), D fine (Unload solo pinned/essential, Close). Separatori solo tra gruppi non vuoti, mai in testa, in coda o doppi.
- «New folder here» rinominato «Move to new folder» (per le regular appunta la scheda prima di creare la cartella); la logica sta in `startNewFolderFromTab(tabId)`.
- `Move to space` disabilitato quando non ci sono altre space, così non apre un sottomenu vuoto.
- Essential: `Move to space` e `Move to new folder` esclusi (portano la scheda in una space che non ha, e `tabs.moveToSpace` la trasformerebbe in regular); restano `Pin to space` e `Remove from essentials`, che sono i due slot dello stesso gruppo.
- `EssentialsGrid.tsx`: `onContextMenu` sul tile chiama `spaces.contextMenu` con `kind: 'tab'`, senza attivare la scheda e con `preventDefault`.

## Files

- `src/features/spaces/main/tabContextMenu.ts` (created)
- `src/features/spaces/main/tabContextMenu.test.ts` (created)
- `src/features/spaces/main/index.ts` (modified)
- `src/features/spaces/renderer/EssentialsGrid.tsx` (modified)
- `README.md` (modified)

## Verification

- Sul Mac (`~/projects/nido`, dopo `corami sync flush`): `pnpm test` (42 file, 254 test), `pnpm typecheck` e `pnpm lint` puliti. Controllo manuale del clic destro non eseguito.
