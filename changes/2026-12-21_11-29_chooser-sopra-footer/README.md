## Change

Il selettore "Create new" del tasto più nello SpacesFooter ora compare in fondo alla sidebar, appena sopra il footer, invece che al centro.

## Decisions

- Lo scrim del selettore resta sopra tutta la sidebar, ma allinea la card in basso (`align-items: flex-end`) con padding inferiore pari a altezza footer, padding della sidebar e gap.
- La posizione dipende da `--sidebar-footer-height` e `--space-5`: se cambia il layout del footer, aggiornare il padding.

## Files

- `src/app/renderer/sidebar/sidebar.css` (modified)

## Verification

Build su client (`pnpm build`) completata.
