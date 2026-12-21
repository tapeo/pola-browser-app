## Change

Rimosso il codice morto rimasto dopo le funzionalità recenti: export e helper non più referenziati, registrazioni duplicate degli import, comandi vecchi dell'updater e voci i18n orfane.

## Decisions

- Rimossi solo simboli e chiavi senza alcun uso in produzione; i test collegati alle funzioni obsolete sono stati rimossi o adeguati.
- Le chiavi i18n dinamiche `{count} ...` sono state mantenute perché costruite a runtime.
- Le nuove voci private browsing in `catalog-common.ts` non sono state toccate.

## Files

- `src/features/{arc-import,chrome-import,safari-import,zen-import}/main/index.ts` (modified)
- `src/features/{arc-import,chrome-import}/shared/messages.ts` (modified)
- `src/features/extensions/main/registry.ts` (modified)
- `src/features/keybindings/main/index.ts`, `shared/keys.ts` (modified)
- `src/features/license/main/policy.ts` (modified)
- `src/features/memory/shared/memory.ts` (modified)
- `src/features/onboarding/shared/steps.ts` (modified)
- `src/features/permissions/main/index.ts` (modified)
- `src/features/profiles/main/index.ts` (modified)
- `src/features/shell/main/index.ts` (modified)
- `src/features/spaces/shared/rootOrder.ts` (modified)
- `src/features/sync/shared/texts.ts` (modified)
- `src/features/themes/main/{parts-parse,token-docs,token-format,tokens}.ts` (modified)
- `src/features/updater/{main/engine,shared/manifest}.ts` (modified)
- `src/shared/common/{constants,i18n,types}.ts`, `src/shared/common/i18n/catalog-*.ts` (modified)
- `src/shared/main/fs-atomic.ts`, `src/shared/renderer/ui/{components.tsx,ui.css}` (modified)
- `src/app/main/bootstrap.ts` (modified)
- `README.md`, test files collegati (modified)

## Verification

`pnpm typecheck`, `pnpm lint`, `pnpm test` sul client.
