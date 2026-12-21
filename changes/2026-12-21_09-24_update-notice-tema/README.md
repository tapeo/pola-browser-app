## Change

L'avviso di aggiornamento nella sidebar torna conforme al tema selezionato: superficie e bordo neutri presi dai token, gerarchia del titolo allineata alle altre card della sidebar, azione secondaria discreta e hook tema registrati per `update-notice` e `license-notice`.

## Decisions

- **Card**: `.update-notice` e `.license-card` sono senza bordo, con superficie `fill-2` e `radius-lg`, padding `space-4`; niente anello blu né hairline giallo, così restano card morbide sopra lo sfondo della sidebar in ogni tema.
- **Titolo e azioni**: titolo a `text-secondary` (come le altre card) invece di `text-caption`, così non è più più piccolo del testo dei bottoni. `Later` passa a `Button variant="plain" small`, senza pillola scura piena, e la riga azioni è centrata verticalmente.
- **Temi**: `update-notice` e `license-notice` entrano in `PART_NAMES`/`PART_DEFINITIONS` (finora erano `data-part` non registrati, quindi rifiutati come sconosciuti da `parts` e assenti dalla guida). Rigenerato `docs/design.md` e aggiornato l'elenco in `docs/themes.md`.

## Files

- `src/app/renderer/sidebar/sidebar.css` (modified)
- `src/features/updater/renderer/UpdateNotice.tsx` (modified)
- `src/features/themes/main/part-registry.ts` (modified)
- `docs/design.md`, `docs/themes.md` (modified)
- `changes/2026-12-21_09-24_update-notice-tema/README.md` (created)

## Verification

Sul client: `tsc` node+web, `eslint` sui file toccati, `vitest` su `themes/main` (guide, hooks, parts, schema) passati; `vitest` su `src/features/updater` (in un primo run `download.test.ts` > cancels when the signal is aborted è fallito, poi passato al rerun isolato).
