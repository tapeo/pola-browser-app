## Change

L'app non scarica e non installa più aggiornamenti: mostra un avviso con Download, che apre `polabrowser.com/download`, su Mac e Windows.

## Decisions

- Rimossi download, Squirrel, NSIS, driver di piattaforma e gli stati e comandi collegati. Una build confezionata con feed e chiave pubblica controlla sempre: firma e cartella Applicazioni non contano più, altrimenti Windows non firmato non riceverebbe avvisi.
- Download apre una tab di Pola e chiude Settings; se la tab non si crea, si usa il browser di sistema. Later nasconde l'avviso fino al prossimo avvio.
- I controlli in background non cambiano lo stato visibile finché non hanno un risultato, così l'avviso non sparisce a ogni controllo.
- Una release senza `minMacOS` o `minWindows` è ignorata su quella piattaforma.
- `artifact` resta nel manifest: le versioni Mac fino alla 1.0.4 lo usano per aggiornarsi da sole alla prossima.
- `updates-staging` viene ancora cancellata all'avvio per togliere i vecchi download.
- La 1.0.4 pubblicata ha ancora il vecchio updater, anche se le note dicono il contrario: queste righe vanno nelle note della prossima versione.

## Files

- `src/features/updater/**` (modified, deleted), `src/app/main/bootstrap.ts`, `src/shared/common/types.ts` (modified)
- `src/app/renderer/settings/{DebugSection.tsx,settings.css}`, `src/app/renderer/sidebar/sidebar.css`, `src/features/themes/main/part-registry.ts` (modified)
- `scripts/release-manifest.d.mts` (modified: mancava `parseLatestReleaseTag` e `pnpm typecheck` falliva), `scripts/release-manifest.test.ts`, `e2e/tests/updater.spec.ts` (modified)
- `docs/{architecture,building,design}.md` (modified)

## Verification

Sul client (checkout principale): `pnpm typecheck`, `pnpm lint`, `pnpm test` (136 file, 871 test), `pnpm build` e `pnpm e2e tests/updater.spec.ts` passati.
