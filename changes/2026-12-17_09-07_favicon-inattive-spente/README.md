## Change

Le favicon dei tab restano sempre a colori, anche da non attive o scaricate: il tab attivo le mostra a piena intensità, gli altri le attenuano solo con l'opacità (0.7 inattivo, 0.55 scaricato). Nessun grayscale.

## Decisions

- Regola in `sidebar.css`: `.tab-row:not(.active):not(.unloaded) .tab-favicon` e `.essential-tile:not(.active):not(.unloaded) .tab-favicon` con `opacity: 0.7`.
- `.tab-row.unloaded .tab-favicon` e `.essential-tile.unloaded .tab-favicon` con `opacity: 0.55`, senza `filter: grayscale()`, così i colori restano riconoscibili.
- `.tab-favicon` ha `opacity: 1` di base e transizione su opacity con `--duration-fast`/`--ease-swift`, così il passaggio attivo/inattivo non è istantaneo.

## Files

- `src/app/renderer/sidebar/sidebar.css` (modified)
