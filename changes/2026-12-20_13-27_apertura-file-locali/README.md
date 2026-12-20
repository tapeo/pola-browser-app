## Change

Pola accetta file locali oltre ai link web: il doppio clic su un `.html` dal Finder (evento `open-file`) o un percorso passato da riga di comando apre una tab con `file://` nello spazio e profilo attivi.

## Decisions

- `toIncomingUrl` accetta solo `http:`, `https:` e `file:` (rifiuta `file:///` senza percorso e gli altri schemi); `toFileUrl` accetta solo percorsi esistenti di file regolari e rifiuta i flag che iniziano con `-`; `toLaunchUrl` prova prima l'URL e poi il percorso, ignorando input con schema.
- `captureOpenUrls()` registra anche `app.on('open-file')` e `app.on('second-instance')` (prima di `ready`) e legge i percorsi in `process.argv` all'avvio; `second-instance` salta `argv[0]` e risolve i percorsi relativi rispetto alla working directory. Tutto passa da `LaunchUrlQueue`, quindi parte dopo il ripristino della sessione e usa `tabs.create` come i link web.
- Il packaging dichiara `.html` e `.htm` in `fileAssociations` (`CFBundleDocumentTypes`); per il doppio clic con l'app installata serve rigenerare e reinstallare il bundle, e `install-app.mjs` aggiorna LaunchServices con `lsregister`.
- I file locali si aprono nel profilo e spazio attivi e restano fuori da history e statistiche (solo http/https); scelta del profilo per link resta fuori scope.

## Files

- `src/features/default-browser/main/launch-urls.ts` (modified)
- `src/features/default-browser/main/launch-urls.test.ts` (modified)
- `src/features/default-browser/main/index.ts` (modified)
- `e2e/tests/features.spec.ts` (modified)
- `electron-builder.yml` (modified)
- `docs/architecture.md` (modified)
- `README.md` (modified)

## Verification

Da eseguire sul Mac: `pnpm test src/features/default-browser/main/launch-urls.test.ts`, `pnpm lint`, `pnpm typecheck`, `pnpm exec playwright test -c e2e/playwright.config.ts e2e/tests/features.spec.ts`, `pnpm build`.

Proposta di commit: `feat(default-browser): open local files from Finder and command line`.
