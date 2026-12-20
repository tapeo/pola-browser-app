## Change

Meno script in `package.json`: una sola entrata per sviluppo (`dev`), release (`release`) e app sul Mac (`app`), senza duplicati.

## Decisions

- `start` rimosso: lo sviluppo si avvia solo con `pnpm dev`.
- `release` è l'unica entrata della pipeline: `pnpm release prepare|build|publish|abort`. La build locale non è più un comando separato.
- `app` è l'unica entrata per la build locale sul Mac: `pnpm app install` esegue `pnpm build`, `scripts/dist.mjs` e `scripts/install-app.mjs` in un solo comando; `pnpm app clean` sostituisce `clean:app` per la copia isolata.
- `scripts/app.mjs` inoltra `install` e `clean`; l'installazione passa da `scripts/install-app.mjs` e la build locale da `scripts/dist.mjs`.
- Script utente: `dev`, `build`, `typecheck`, `lint`, `test`, `e2e`, `e2e:headed`, `release`, `app`.
- `build:native` e `notices` rimossi dagli script pubblici: la compilazione nativa è dentro `build`, generate-notices è eseguito internamente da `release.mjs`.
- `postinstall` resta perché è un lifecycle hook di pnpm, non un comando utente.

## Files

- `package.json` (modified)
- `scripts/app.mjs` (created)
- `scripts/release.mjs` (modified)
- `scripts/dist.mjs` (unchanged, invoked by `pnpm app install`)
- `scripts/install-app.mjs` (modified)
- `scripts/clean-app.mjs` (modified)
- `README.md` (modified)
- `docs/release.md` (modified)

## Verification

- `node --check` su `scripts/app.mjs`, `scripts/release.mjs`; `package.json` valido.
- Non eseguiti build/install sul Mac in questo passaggio.
