## Change

`pnpm release:build` accetta `--skip-tests` per saltare `typecheck`, `lint`, `test` e la suite Playwright `e2e` e costruire la DMG senza eseguire le verifiche; il manifest registra `tests: "skipped"` ed `e2e: "skipped"`.

## Decisions

- `--skip-tests` salta in un colpo solo `typecheck`, `lint`, `test` e `e2e`; `--skip-e2e` resta per saltare solo la suite Playwright e registrare `e2e: "skipped"`.
- Il manifest aggiunge `tests: "ran" | "skipped"`; il log finale di `build` e `publish` mostra sia lo stato dei test sia quello degli e2e. I manifest precedenti senza `tests` vengono letti come test eseguiti.
- Le verifiche di firma, entitlement, addon, self-check `mode: native`, notarizzazione e Gatekeeper restano sempre attive: l'opzione salta solo i test, non i controlli sulla build.

## Files

- `scripts/release.mjs` (modified)
- `docs/release.md` (modified)
- `changes/2026-12-18_14-21_release-skip-tests/README.md` (created)

## Verification

- `node --check scripts/release.mjs`.
- `pnpm lint` sul Mac.
