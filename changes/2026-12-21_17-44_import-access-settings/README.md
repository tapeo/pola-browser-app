## Change

Chrome, Arc e Zen mostrano un tasto `Open System Settings` quando macOS blocca l'accesso ai dati di altre app (Files & Folders), come già fa Safari per l'Accesso completo al disco.

## Decisions

- I driver `platform.darwin.ts` espongono `accessSettingsUrl()` con `x-apple.systempreferences:com.apple.preference.security?Privacy_FilesAndFolders`; su Windows/Linux è vuoto e un errore di permesso resta `failed`.
- `EPERM`/`EACCES` viene classificato come `denied` da `src/shared/main/fs-errors.ts` in Chrome (cartella, profili e `Bookmarks`), Arc (`StorableSidebar.json`) e Zen (`profiles.ini`, sessione); Safari usa gli stessi helper.
- Ogni scan ha lo stato `denied`; renderer e onboarding mostrano `Open System Settings` e il comando `<feature>Import.openAccessSettings` apre Files & Folders. `Check again` resta disponibile.
- I nuovi messaggi sono in `catalog-imports.ts` per en/it/fr/de/es.

## Files

- `src/shared/main/fs-errors.ts` (created)
- `src/features/zen-import/shared/messages.ts` (created)
- `src/features/zen-import/main/platform.test.ts` (created)
- `src/features/{chrome,arc,zen}-import/{main,renderer,shared}/...`, `src/features/safari-import/main/safari-bookmarks.ts` (modified)
- `src/features/onboarding/renderer/ArcImportRow.tsx`, `ChromeImportRow.tsx`, `ImportStep.tsx` (modified)
- `src/app/main/features.ts`, `src/shared/common/i18n/catalog-imports.ts` (modified)
- `README.md`, `docs/architecture.md` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (150 file, 963 test) passati sul client.
