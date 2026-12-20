## Change

Unificata la risoluzione del drag and drop della sidebar su righe misurate e resolver puri, con le regole e l'indicatore di Search: cartelle prima dei tab, testata cartella primo terzo before / resto into, niente zona after, indicatore unico con rientro per profondita.

## Decisions

- La logica di spostamento cartelle vive in `shared/folderMove.ts`; main e renderer usano lo stesso `planFolderMove`.
- `sidebarLines` produce le righe pinned disegnate (cartelle, tab, tab attivo visibile dentro cartelle piegate); `resolveTabDrop` e `resolveFolderDrop` ricevono y e righe misurate con i loro rettangoli e restituiscono piano, mark, cartella evidenziata o null.
- La sezione pinned ha un solo `onDragOver`/`onDrop`; `FolderItem` e `TabRow` pinned non hanno piu handler di drop ne stopPropagation. La sezione regular mantiene i suoi handler su TabRow.
- Il drop tab calcola `beforeTabId` dal sibling successivo all'ancora; il drop cartella esclude le righe del sottoalbero trascinato, rifiuta discendenti e limiti di profondita, e tratta sopra la prima e sotto l'ultima riga come estremi del top level.
- Mark: linea prima/dopo sulla riga ancora o in coda al contenuto, rientro `--drop-indent`; evidenziazione `drop-into` sulla testata cartella.
- `repairFolderTree` ora ripulisce anche i placement con `folderId` mancante o di un altro space e normalizza gli ordini pinned.
- La regola a tre zone con after sulla testata non va reintrodotta: after si ottiene con before della cartella successiva o in coda al livello.

## Files

- `src/features/spaces/shared/folderMove.ts` (created)
- `src/features/spaces/shared/sidebarLines.ts` (created)
- `src/features/spaces/shared/sidebarDrop.ts` (created)
- `src/features/spaces/shared/sidebarLines.test.ts` (created)
- `src/features/spaces/shared/sidebarDrop.test.ts` (created)
- `src/features/spaces/renderer/pinnedDrop.ts` (created)
- `src/features/spaces/renderer/dropMark.ts` (created)
- `src/features/spaces/renderer/folderDrop.ts` (deleted)
- `src/features/spaces/main/folderState.ts` (modified)
- `src/features/spaces/main/folderState.test.ts` (modified)
- `src/features/spaces/renderer/SpaceTree.tsx` (modified)
- `src/features/spaces/renderer/FolderItem.tsx` (modified)
- `src/features/spaces/renderer/TabRow.tsx` (modified)
- `src/app/renderer/sidebar/sidebar.css` (modified)
- `e2e/tests/features.spec.ts` (modified)
