## Change

Nel menu contestuale dello spazio nel footer c'è ora `Unload space`, che scarica tutte le schede caricate dello spazio senza chiuderle.

## Decisions

- Comando `spaces.unload` (`spaceId` opzionale, default spazio attivo) e azione `unloadSpace`: considera solo le placement dello spazio (`pinned` e `regular`, comprese le cartelle), esclude gli essentials che non appartengono a uno spazio, e richiama `unloadTab` su ogni scheda caricata.
- La voce nel menu è sempre presente e disabilitata quando lo spazio non ha schede caricate; sta dopo il primo separatore, prima di `Clear unpinned tabs` (che resta solo con schede regular) e del separatore prima di `Delete space`.
- Aggiunto `spaces.unload` all'elenco dei comandi assegnabili in `docs/keybindings.md`.

## Files

- `src/features/spaces/main/index.ts` (modified)
- `e2e/tests/tabs.spec.ts` (modified)
- `docs/keybindings.md` (modified)

## Verification

Sul Mac (`~/projects/nido`, dopo `corami sync flush`): `pnpm typecheck`, `pnpm lint`, `pnpm test` (45 file, 285 test) e `pnpm build` puliti; `pnpm exec playwright test -c e2e/playwright.config.ts e2e/tests/tabs.spec.ts -g "space: unload"` passato (1 test).
