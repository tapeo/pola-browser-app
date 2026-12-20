## Change

Le cartelle della sidebar ora risultano inattive, con icona e nome attenuati, quando nessun tab nella loro gerarchia è caricato.

## Decisions

- Una cartella è attiva se almeno un tab del suo sottoalbero ha `runtime.loaded`; il conteggio continua a includere i tab dei sottoalberi.
- La regola vale anche per cartelle annidate e vuote: una cartella padre è attiva quando un sottoalbero contiene un tab caricato, le cartelle sorelle sono valutate separatamente.
- Lo stato inattivo riusa `tab-unloaded-opacity` (0.55) su `.folder-icon` e `.folder-name`; il conteggio resta `label-3`.
- Il nome della cartella passa da `label-2` a `label`; hover e drop-into riportano icona e nome a opacità 1, il rename non applica lo stato inattivo.
- Nessun nuovo token di tema e nessuna modifica a registro token o test di contrasto; la varianza resta del tema.
- `data-inactive` (`true`/`false`) e la classe `inactive` stanno su `.folder-header`, non su `.folder`, per non attenuare figli e sottoalberi.

## Files

- `src/features/spaces/renderer/FolderItem.tsx` (modified)
- `src/app/renderer/sidebar/sidebar.css` (modified)
- `docs/themes.md` (modified)
- `docs/architecture.md` (modified)
- `e2e/tests/features.spec.ts` (modified)
- `changes/2026-12-17_18-43_cartelle-inattive/README.md` (created)

## Verification

- Sul client Mac: `pnpm typecheck`, `pnpm lint`, `pnpm test` (379 test) e `pnpm build` verdi.
- `pnpm exec playwright test -c e2e/playwright.config.ts tests/features.spec.ts -g folders`: 4 test passati, incluso il nuovo stato inattivo annidato.
- Controllo visivo del tema Slack scuro e di un tema chiaro: da fare.
