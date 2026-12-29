## Change

Lo sfondo in hover e selezionato delle righe dentro una cartella ora parte 2px più a destra, così la riga verticale della cartella non tocca più lo sfondo del tab, senza spostare icone e testo.

## Decisions

- `--row-inset: var(--space-1)` (2px) è definito solo su `.folder-children`: margine a sinistra su righe e intestazioni e `padding-left` ridotto di altrettanto, così riga → icona resta 11px e i tab fuori cartella non cambiano.
- Il rientro sta sulle righe, non sul contenitore: nelle sottocartelle non si accumula.
- Gli indicatori di drop `.drop-before` / `.drop-after` sottraggono `--row-inset` dal `left` perché sono posizionati rispetto alla riga.
- `padding-left` va dichiarato dopo lo shorthand `padding` in `.folder-header` e `.tab-row-content`, che altrimenti lo azzera.

## Files

- `src/app/renderer/sidebar/sidebar.css` (modified)
- `changes/2026-12-29_14-35_spazio-riga-cartella/README.md` (created)

## Verification

- Build `electron-vite` e test E2E `aligns tabs with sibling folders and indents one level per depth` passati sul Mac; cattura della sidebar con tab attivo e in hover controllata a vista.
- Committed as `fix(sidebar): inset folder rows from the guide line`.
