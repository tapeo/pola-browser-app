## Change

Nuova sezione Import in Settings: legge un profilo Zen Browser e aggiunge spazi, cartelle e tab come nuovi spazi Nido, senza modificare quelli esistenti.

## Decisions

- Feature `zen-import` (spaces, profiles, shell), comandi `zenImport.scan` e `zenImport.run`, nessuna slice o view provider.
- Sorgente: `zen-sessions.jsonlz4`, fallback `sessionstore-backups/recovery.jsonlz4`, da `profiles.ini` in `appData/zen`. Decoder LZ4 interno, nessuna dipendenza npm.
- Profili solo con file di sessione; default da `Install Default`, poi `Default=1`, poi mtime. Il renderer passa la chiave `Path` dell'ini, mai un path.
- Sempre nuovi spazi (suffisso ` (Zen)` per nomi esistenti); essential globali; cartelle Zen annidate appiattite come `Padre / Figlio`, emesse dopo il genitore, tenute solo se contengono tab; `collapsed` conservato.
- Tab: URL e titolo dalla entry corrente, favicon `data:image/` fino a 64 KB, `history` null, `pinnedUrl` per essential e pinned, `profileId` del profilo di default. Attivo per spazio il `lastAccessed` piu alto, non caricato. Scartati `zenIsEmpty`, URL non web, duplicati nel contenitore, item malformati (contati in `skipped`).
- Scrittura in una sola mutate tramite `importSpaces` e `applyImport`; record dei tab in blocco con `TabManager.addRecords`; `activeSpaceId` invariato.
- UI: sezione Import tra Search e About, conferma con `showMessage` sulla finestra focalizzata.

## Files

- `src/features/spaces/main/import-plan.ts` (created)
- `src/features/spaces/main/import-plan.test.ts` (created)
- `src/features/zen-import/main/index.ts` (created)
- `src/features/zen-import/main/mozlz4.ts` (created)
- `src/features/zen-import/main/zen-icons.ts` (created)
- `src/features/zen-import/main/zen-profiles.ts` (created)
- `src/features/zen-import/main/zen-session.ts` (created)
- `src/features/zen-import/main/zen-plan.ts` (created)
- `src/features/zen-import/main/mozlz4.test.ts` (created)
- `src/features/zen-import/main/zen-profiles.test.ts` (created)
- `src/features/zen-import/main/zen-session.test.ts` (created)
- `src/features/zen-import/main/zen-plan.test.ts` (created)
- `src/features/zen-import/renderer/ZenImportSection.tsx` (created)
- `src/features/zen-import/renderer/index.ts` (created)
- `src/features/zen-import/shared/types.ts` (created)
- `src/shared/common/types.ts` (modified)
- `src/features/spaces/main/index.ts` (modified)
- `src/features/tabs/main/manager.ts` (modified)
- `src/app/main/features.ts` (modified)
- `src/app/renderer/settings/Settings.tsx` (modified)
- `eslint.config.mjs` (modified)
- `docs/architecture.md` (modified)
- `README.md` (modified)

## Verification

- `pnpm exec vitest run src/features/zen-import/main src/features/spaces/main/import-plan.test.ts` (20 passed).
- `pnpm exec eslint` sui file nuovi.