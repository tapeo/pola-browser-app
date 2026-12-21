## Change

Registrato `site-settings` tra i nomi finestra dei temi: il nuovo renderer del modal Impostazioni del sito usa `data-window="site-settings"` e faceva fallire `hooks.test.ts` (e quindi il controllo release).

## Decisions

- `WINDOW_NAMES` in `src/features/themes/main/tokens.ts` include `site-settings` dopo `drm`; aggiornati `docs/design.md` (guida generata) e `docs/themes.md` per lo stesso elenco.
- Nessun nuovo token o regione: la finestra eredita i default come le altre.

## Files

- `src/features/themes/main/tokens.ts` (modified)
- `docs/design.md`, `docs/themes.md` (modified)

## Verification

- `pnpm test` e `pnpm lint` sul client macOS.
