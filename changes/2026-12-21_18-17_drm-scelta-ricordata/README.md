## Change

La scelta "Continue without DRM" viene ricordata per sito e profilo, così le visite successive non mostrano più la pagina di avviso DRM.

## Decisions

- La preferenza è salvata nella slice persistente `drm` come mappa `profileId -> sito -> true`, con chiave del sito ricavata dal dominio registrabile (`tldts`) e fallback all'host per IP e host locali.
- I profili privati tengono le eccezioni solo in memoria e le azzerano a `profile.session-ended`; `profile.deleted` rimuove le eccezioni del profilo dallo store.
- `drm.continue` registra l'eccezione e mantiene anche la soppressione per tab e URL fino alla navigazione altrove. Non è stata aggiunta una checkbox: la scelta esplicita viene salvata direttamente.
- La soppressione per tab e URL resta in memoria; la pagina di avviso non cambia.

## Files

- `src/features/drm/main/index.ts` (modified)
- `src/features/drm/main/site-preference.ts`, `src/features/drm/main/site-preference.test.ts` (created)
- `e2e/tests/drm.spec.ts`, `docs/architecture.md`, `README.md` (modified)

## Verification

- Sul client macOS: `pnpm typecheck`, `pnpm lint`, `pnpm test` (152 file, 979 test), `pnpm build` e `pnpm e2e tests/drm.spec.ts` (3 test) passati.
