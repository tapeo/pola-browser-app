## Change

Nell'intestazione delle cartelle della sidebar non c'è più la freccia di espansione: l'icona cartella aperta/chiusa e il clic sulla riga bastano a indicare lo stato.

## Decisions

- Rimosso `DisclosureChevron` da `FolderItem`; il toggle resta sul clic dell'intestazione e l'icona cartella continua a cambiare tra chiusa e aperta.
- `.folder-header` usa lo stesso padding orizzontale di `.tab-row` (`var(--space-4)`), così l'icona della cartella resta allineata alle favicon dei tab.
- Il conteggio dei tab nella cartella resta invariato.

## Files

- `src/features/spaces/renderer/FolderItem.tsx` (modified)
- `src/app/renderer/sidebar/sidebar.css` (modified)

## Verification

- `pnpm typecheck`, `pnpm test` (206 passed), `pnpm exec eslint src/features/spaces/renderer/FolderItem.tsx`.
