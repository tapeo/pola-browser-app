## Change

La cronologia di `Ctrl+Tab` rimuove anche i tab scaricati (`tab.unloaded`), così dopo un unload con ⌘W non riapre il tab appena scaricato ma torna al tab visto prima.

## Decisions

- `recentTabIds` perde il tab in `tab.unloaded`, come già avviene in `closeTabInternal` per i tab chiusi; il tab appena scaricato non resta quindi come ultimo tab valido.
- L'elezione del nuovo tab attivo dopo l'unload resta invariata e spinge il nuovo attivo in testa alla cronologia.

## Files

- `src/features/spaces/main/index.ts` (modified)
- `e2e/tests/tabs.spec.ts` (modified)
- `docs/keybindings.md` (modified)
- `changes/2026-12-21_10-50_ctrl-tab-dopo-unload/README.md` (created)

## Verification

Sul client: `pnpm typecheck`, `pnpm vitest run src/features/spaces` (72 test) e `pnpm build` passati; test e2e `tabs: ⌘W unload drops the tab from the last-tab history` passato.
