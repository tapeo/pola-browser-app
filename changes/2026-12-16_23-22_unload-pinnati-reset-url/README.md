## Change

L'unload di un tab pinnato o essenziale lo riporta al suo `pinnedUrl`: scarta l'URL e la history raggiunti navigando, e alla riattivazione carica la pagina pinnata da zero.

## Decisions

- `pinnedResetPatch` in `src/features/spaces/main/state.ts` decide il reset: `null` se `pinnedUrl` è vuoto o se URL e history sono già a posto; altrimenti `url = pinnedUrl`, `history = null`. Stesso URL: titolo e favicon restano. URL diverso: titolo `''`; favicon tenuto solo se l'origin coincide (parse fallito = origin diversa).
- `TabManager.unloadTab(tabId, { discardHistory })` salta `captureHistory` quando il reset scarta la history.
- `unloadTab` in `spaces/main/index.ts`: per pinned ed essential calcola la patch e la applica sia dopo l'unload sia, se il tab è già scarico, senza view (utile dopo un riavvio). `pinnedUrl` vuoto (tab vecchi o import) conserva il comportamento con history.
- `moveTab` gestisce `pinnedUrl` per ogni percorso, drag compreso: regular -> `''`; regular -> pinned/essential prende `url`; pinned <-> essential conserva il proprio o prende `url` se vuoto. `pinToggle` e `makeEssential` non lo assegnano più; `reopenClosed` e import Zen restano come sono.
- Il riavvio non conta come unload: conserva l'ultima pagina; il reset avviene solo con unload esplicito.
- `README.md` e `docs/architecture.md` aggiornati; il test e2e del primo flusso verifica reset a `pinnedUrl`, history nulla, favicon/titolo e la regola su `pinnedUrl` di `moveTab`.

## Files

- `src/features/spaces/main/state.ts` (modified)
- `src/features/spaces/main/state.test.ts` (modified)
- `src/features/spaces/main/index.ts` (modified)
- `src/features/tabs/main/manager.ts` (modified)
- `e2e/tests/tabs.spec.ts` (modified)
- `README.md` (modified)
- `docs/architecture.md` (modified)

## Verification

- Sul client (copia sincronizzata): `npm run lint` pulito; `vitest run src/features/spaces/main/state.test.ts` (10 passed); `npm run build` ok; `npm run e2e -- e2e/tests/tabs.spec.ts` (8 passed).
- `npm run typecheck` e `npm test` hanno errori preesistenti fuori da questa modifica in `import-plan.test.ts`, `zen-plan.ts`, `zen-plan.test.ts` e `folderState.test.ts`.
