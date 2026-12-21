## Change

Localizzata l'interfaccia di Pola in inglese, italiano, francese, tedesco e spagnolo, con rilevamento della lingua di sistema, selettore in Impostazioni > Generali, menu applicativo, dialoghi nativi, messaggi renderer, attributi `lang` e formati data/numero localizzati. L'inglese resta default e fallback.

## Decisions

- Lingue supportate: `en`, `it`, `fr`, `de`, `es`; `resolveLocale(setting, systemLocales)` usa la lingua esplicita, poi la prima lingua di sistema supportata, altrimenti `en`. I tag regionali (`it-IT`, `fr_CA`, `es-419`) si riducono alla lingua base.
- Nuovo campo `language: 'system' | 'en' | 'it' | 'fr' | 'de' | 'es'` nello slice `settings` (versione 7, default `system`, migrazione da v6), incluso nella sincronizzazione cloud e in Impostazioni > Generali > Lingua.
- I cataloghi stanno in `src/shared/common/i18n/catalog-*.ts`: la chiave inglese e le cinque traduzioni sono nella stessa voce, con parametri `{name}`. `shared/main/i18n.ts` espone `t()`/`mainLocale()` per il main; `shared/renderer/i18n.ts` espone `t()`/`currentLocale()` e aggiorna `<html lang>` e `<title>` da `ViewState.locale`.
- Il main applica la locale dopo `store.load()` (`shell.applyLocaleFromSettings`), emette `locale.updated` e `keybindings` ricostruisce il menu; i titoli delle finestre ausiliarie si aggiornano. Il selettore richiede `shell.updateSettings` patch `language`.
- Non modificare `pola-web` in questo thread: la dicitura del sito resta finché la localizzazione non viene data per completata lì.
- Date, ore e numeri usano `Intl` con la locale attiva; `formatBytes`, `formatDuration`, `formatVisits`, `formatMemory` e `platformCopy` accettano una locale opzionale e mantengono l'inglese quando omessa, così i test esistenti restano validi.

## Files

- `src/shared/common/i18n.ts` (created)
- `src/shared/common/i18n/types.ts`, `messages.ts`, `catalog-common.ts`, `catalog-downloads.ts`, `catalog-settings.ts`, `catalog-spaces.ts`, `catalog-imports.ts`, `catalog-onboarding.ts`, `catalog-themes.ts`, `catalog-services.ts`, `catalog-main.ts` (created)
- `src/shared/common/i18n.test.ts` (created)
- `src/shared/main/i18n.ts` (created)
- `src/shared/renderer/i18n.ts` (created)
- `src/shared/common/{format,platform,settings,settings.test,types}.ts` (modified)
- `src/shared/renderer/{platform,pola,ui/components.tsx}` (modified)
- `src/app/main/bootstrap.ts`, `src/app/renderer/settings/*`, `src/app/renderer/sidebar/Sidebar.tsx`, `src/app/renderer/tabdrop/TabDrop.tsx`, `src/app/renderer/panelresizer/main.tsx` (modified)
- `src/features/{arc-import,chrome-import,safari-import,zen-import}/{main,renderer,shared}/**` (modified)
- `src/features/{default-browser,downloads,extensions,find,history,keybindings,license,media,memory,navigation,onboarding,permissions,profiles,side-panel,spaces,statistics,suggestions,sync,tabs,themes,updater,webauthn}/{main,renderer,shared}/**` (modified)
- `README.md`, `docs/architecture.md` (modified)
- `changes/2026-12-21_12-15_localizzazione-interfaccia/README.md` (created)

## Verification

Sul client in copia dedicata: `pnpm typecheck`, `pnpm lint`, `pnpm test` (137 file, 875 test), `pnpm build` e `pnpm e2e tests/smoke.spec.ts tests/profiles.spec.ts` (10 test) passati.
