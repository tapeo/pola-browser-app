## Change

Con la sidebar a destra il semaforo di macOS copriva la pagina, e nome, rinomina degli spazi e menu estensioni uscivano dalla sidebar.

## Decisions

- Il semaforo segue la sidebar: in alto a destra la sua x è `larghezza finestra - 76`, e non si riposiziona a schermo intero.
- La soglia di 80 px per mostrarlo vale su entrambi i lati.
- `.sidebar` ha un `transform`: i riquadri `position: fixed` al suo interno usano coordinate relative alla sidebar, non alla finestra.

## Files

- `src/features/shell/main/{platform.ts,platform.darwin.ts,platform.test.ts,index.ts}`
- `src/features/spaces/renderer/SpacesFooter.tsx`
- `src/features/extensions/renderer/ExtensionsMenu.tsx`
- `e2e/tests/sidebar-right.spec.ts`
- `src/features/themes/main/guide-template.md`, `docs/{design.md,themes.md,architecture.md}`
