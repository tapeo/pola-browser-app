## Change

La pagina di avviso DRM offre **Continue without DRM** anche per gli avvisi da richiesta key system (Widevine/PlayReady), non solo per il fallback sui domini streaming: il tasto riapre comunque il sito nel tab.

## Decisions

- Rimossi `canContinueFromWarning` / `canContinueWarning` e il controllo sul motivo in `drm.continue`: il tasto Continue è sempre mostrato e il comando carica l'URL originale.
- La soppressione degli avvisi resta per tab e URL fino alla navigazione altrove, quindi la richiesta EME ripetuta dal sito non riapre la pagina di avviso.
- Aggiornati test unitari, e2e (`drm.spec.ts`), `README.md` e `docs/architecture.md`.

## Files

- `src/features/drm/renderer/DrmWarningPage.tsx`, `src/features/drm/main/index.ts`, `src/features/drm/main/actions.ts`, `src/features/drm/shared/contract.ts` (modified)
- `src/features/drm/shared/contract.test.ts`, `src/features/drm/main/actions.test.ts`, `e2e/tests/drm.spec.ts` (modified)
- `README.md`, `docs/architecture.md` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (149 file, 951 test) e `pnpm build` passati.
- `pnpm e2e tests/drm.spec.ts` non eseguibile in questo ambiente: manca un display (`Process failed to launch!`); i test e2e vanno eseguiti sul client.
