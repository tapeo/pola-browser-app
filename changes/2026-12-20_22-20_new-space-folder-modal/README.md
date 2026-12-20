## Change

Il `+` nella riga degli spazi apre un modal con la scelta "Space" o "Folder" invece di creare subito uno spazio.

## Decisions

- "Space" chiama `spaces.create` (crea lo spazio e apre la rinomina inline come prima).
- "Folder" chiama il nuovo comando `spaces.newFolder`, che spinge l'evento UI `folder-new` con `tabId: null`, `parentId: null`: SpaceTree mostra `FolderNewInput` in cima al contenuto dello spazio attivo.
- Modal renderizzato in `SpacesFooter` come scrim assoluto dentro `.sidebar` (z-index 60), chiuso da click fuori o Escape; focus sulla prima opzione e Tab ciclico tra le due.
- Nessun px grezzo nei CSS: `max-width` del modal usa `var(--extensions-menu-width)`.

## Files

- `src/features/spaces/renderer/SpacesFooter.tsx` (modified)
- `src/features/spaces/main/index.ts` (modified)
- `src/app/renderer/sidebar/sidebar.css` (modified)
- `changes/2026-12-20_22-20_new-space-folder-modal/README.md` (created)

## Verification

`pnpm typecheck`, `pnpm lint`, `pnpm test` (132 file, 848 test) sul Mac.
