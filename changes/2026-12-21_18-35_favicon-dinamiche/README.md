## Change

Le favicon dinamiche inviate dai siti (SVG, `blob:`, più `<link>`, lampeggio) vengono mostrate nel tab come fa Zen, senza salvare l'icona di stato nella cronologia o nei suggerimenti.

## Decisions

- `TabRuntime.liveFavicon` vive solo in memoria e ha priorità su `record.favicon` in `TabIcon`; si azzera con navigazione, ricarica, crash e unload.
- Le icone arrivate entro 5 secondi da `did-finish-load` o da una navigazione interna aggiornano `record.favicon` (e `pinnedFavicon`); quelle successive solo `liveFavicon`. Un'icona uguale a quella mostrata non scrive nulla.
- Ordine dei candidati in `favicon-candidates.ts`: `<link>` della pagina, URL nuovi prima dei già visti, PNG/ICO prima di SVG, `/favicon.ico` per ultimo.
- Gli SVG diventano data URL fino a 64 KB; i `blob:` si convertono in PNG 32×32 nella pagina con `FAVICON_LINKS_SCRIPT`.
- I caricamenti sono serializzati per tab: si completa quello in corso e poi si carica solo l'ultima richiesta, con cache per tab di 8 voci.
- Non esistono badge, pallini o feature `attention` (sostituito da `2026-12-23_14-10_badge-notifiche-tab`).

## Files

- `src/features/tabs/main/{manager,favicon-candidates,favicon-html}.ts`, `favicon-policy.ts` (created), rispettivi test (modified)
- `src/shared/common/types.ts`, `src/features/tabs/main/index.ts` (modified)
- `src/features/spaces/renderer/{TabIcon,TabRow}.tsx`, `src/features/navigation/renderer/openTabs.test.ts` (modified)
- `e2e/harness/server.ts`, `e2e/tests/tabs.spec.ts` (modified)
- `docs/architecture.md` (modified)

## Verification

Sul client macOS: `pnpm typecheck`, `pnpm lint`, `pnpm test` (153 file, 991 test), `pnpm build` e `pnpm e2e tests/tabs.spec.ts` (14 test) passati.
