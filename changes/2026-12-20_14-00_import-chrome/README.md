# Change

Aggiunta la funzionalità `chrome-import`: Settings › Import e il welcome setup leggono i segnalibri di Google Chrome (un profilo alla volta) e li importano come tab pinnate e cartelle chiuse in una nuova space, con le favicon dalla cache SQLite di Chrome e il recupero in background delle mancanti.

# Decisions

- **Sorgente**: `~/Library/Application Support/Google/Chrome` con `Local State` (`profile.info_cache`, `profile.last_used`) e fallback sulla scansione di `Default` / `Profile N`; solo cartelle con un file `Bookmarks` regolare, chiavi non sicure, `System Profile` e `Guest Profile` escluse. Nessun Full Disk Access richiesto.
- **Bookmarks**: JSON semplice, tre radici (`bookmark_bar` alla radice, `other` e `synced` come cartelle chiuse solo se non vuote), URL solo http/https con credenziali rimosse, dedup per contenitore, cartelle oltre 5 livelli appiattite, tetto 2.000 bookmark, cartelle vuote scartate.
- **Nomi space**: `Chrome` con un solo profilo, `Chrome (<nome profilo>)` con più profili, collisioni con suffisso ` 2`, ` 3`, ...; emoji 🌐.
- **Favicon**: `loadChromeIcons` eseguito solo dopo la conferma dell'utente; copia `Favicons` (e sidecar) in una cartella temporanea, apre la copia in sola lettura con `node:sqlite`, risolve URL/origin via `icon_mapping` e legge `favicon_bitmaps` solo per gli `icon_id` trovati, preferendo larghezze 32-64; PNG passano, ICO via `icoToPng`, data URL oltre 64 KB scartati. Errori non bloccanti, cartella temporanea sempre rimossa.
- **UX**: profili multipli mostrano il selettore profilo; lo stato `failed` conserva `profiles`/`selectedKey` così la tendina resta utilizzabile. Ordine in Settings e onboarding: Zen, Arc, Chrome, Safari.
- **Out of scope**: tab aperte, Tab Groups, cronologia, password, cookie, estensioni e altri canali Chromium.

# Files

- `src/features/chrome-import/shared/types.ts` (created)
- `src/features/chrome-import/shared/messages.ts` (created)
- `src/features/chrome-import/main/chrome-profiles.ts` (created)
- `src/features/chrome-import/main/chrome-profiles.test.ts` (created)
- `src/features/chrome-import/main/chrome-bookmarks.ts` (created)
- `src/features/chrome-import/main/chrome-bookmarks.test.ts` (created)
- `src/features/chrome-import/main/chrome-icons.ts` (created)
- `src/features/chrome-import/main/chrome-icons.test.ts` (created)
- `src/features/chrome-import/main/chrome-plan.ts` (created)
- `src/features/chrome-import/main/chrome-plan.test.ts` (created)
- `src/features/chrome-import/main/index.ts` (created)
- `src/features/chrome-import/renderer/useChromeImport.ts` (created)
- `src/features/chrome-import/renderer/useChromeImport.test.ts` (created)
- `src/features/chrome-import/renderer/ChromeImportGroup.tsx` (created)
- `src/features/chrome-import/renderer/index.ts` (created)
- `src/features/onboarding/renderer/ChromeImportRow.tsx` (created)
- `src/features/onboarding/renderer/ImportStep.tsx` (modified)
- `src/features/onboarding/shared/steps.ts` (modified)
- `src/features/onboarding/shared/steps.test.ts` (modified)
- `src/app/main/features.ts` (modified)
- `src/app/renderer/settings/ImportSection.tsx` (modified)
- `eslint.config.mjs` (modified)
- `e2e/tests/onboarding.spec.ts` (modified)
- `docs/architecture.md` (modified)
- `README.md` (modified)
- `changes/2026-12-20_14-00_import-chrome/README.md` (created)

# Verification

`pnpm test` (110 file, 717 test), `pnpm typecheck`, `pnpm lint`, `pnpm build` puliti sul client. `e2e/tests/onboarding.spec.ts`: 8 test passati (verificata anche la riga Chrome allo step 1). Non verificato con Chrome reale aperto/chiuso.
