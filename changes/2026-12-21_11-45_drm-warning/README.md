## Change

Le pagine che richiedono DRM non supportato mostrano un avviso interno nel tab con azioni esplicite per aprire la stessa URL in un altro browser, invece di tentare la riproduzione o reindirizzare altrove.

## Decisions

- In questa release non si implementa la riproduzione DRM né la firma VMP; il rilevamento copre solo key system Widevine (`com.widevine.*`) e PlayReady (`com.microsoft.playready*`) tramite shim main-world sul preload dei tab, più la lista di domini streaming noti in `src/features/drm/main/domains.ts`.
- La pagina di avviso è il renderer entry `src/app/renderer/drm` servito da `pola-drm://warning/` (schema privilegiato registrato prima di `app.whenReady()`, handler per sessione profilo, proxy del dev server in sviluppo): niente redirect automatico e nessun tentativo di aprire Pola o il browser predefinito.
- I driver di piattaforma (`platform.ts`, `platform.darwin.ts`, `platform.win32.ts`) elencano solo browser installati diversi da Pola e lanciano direttamente l'app/eseguibile scelto; Pola non usa mai `shell.openExternal` e non può andare in loop se è il browser predefinito.
- Il record del tab conserva l'URL originale (ripristinato da `did-start-navigation`/`tab.navigated`); la voce della pagina DRM viene rimossa dalla cronologia quando l'avviso ha finito di caricare, così Back torna alla pagina precedente. Lo stato dell'avviso è solo in memoria, non nello store.
- "Continue without DRM" compare solo per l'avviso da lista domini e sopprime gli avvisi per quel tab e URL finché non si naviga altrove; per una richiesta EME esplicita resta solo l'apertura in un altro browser o Back.
- Aggiungere `drm` in `WINDOW_NAMES`/`WINDOW_DEFINITIONS` e in `docs/design.md`/`docs/themes.md` quando si aggiungono hook di tema alla pagina.

## Files

- `src/features/drm/shared/contract.ts` (created)
- `src/features/drm/shared/contract.test.ts` (created)
- `src/features/drm/preload/index.ts` (created)
- `src/features/drm/preload/shim.ts` (created)
- `src/features/drm/preload/shim.test.ts` (created)
- `src/features/drm/preload/platform.ts` (created)
- `src/features/drm/main/index.ts` (created)
- `src/features/drm/main/detection.ts` (created)
- `src/features/drm/main/detection.test.ts` (created)
- `src/features/drm/main/domains.ts` (created)
- `src/features/drm/main/domains.test.ts` (created)
- `src/features/drm/main/actions.ts` (created)
- `src/features/drm/main/actions.test.ts` (created)
- `src/features/drm/main/platform.ts` (created)
- `src/features/drm/main/platform.darwin.ts` (created)
- `src/features/drm/main/platform.win32.ts` (created)
- `src/features/drm/main/platform.test.ts` (created)
- `src/features/drm/main/protocol.ts` (created)
- `src/features/drm/main/protocol.test.ts` (created)
- `src/features/drm/main/spawn.ts` (created)
- `src/features/drm/renderer/DrmWarningPage.tsx` (created)
- `src/features/drm/renderer/drm.css` (created)
- `src/features/drm/renderer/index.ts` (created)
- `src/app/renderer/drm/index.html` (created)
- `src/app/renderer/drm/main.tsx` (created)
- `src/app/renderer/drm/DrmWarning.tsx` (created)
- `src/app/preload/tab.ts` (modified)
- `src/app/main/features.ts` (modified)
- `src/app/main/bootstrap.ts` (modified)
- `src/features/tabs/main/manager.ts` (modified)
- `src/features/themes/main/tokens.ts` (modified)
- `src/shared/common/types.ts` (modified)
- `electron.vite.config.ts` (modified)
- `eslint.config.mjs` (modified)
- `docs/architecture.md` (modified)
- `docs/design.md`, `docs/themes.md` (modified)
- `README.md` (modified)
- `e2e/harness/server.ts` (modified)
- `e2e/tests/drm.spec.ts` (created)
- `changes/2026-12-21_11-45_drm-warning/README.md` (created)

## Verification

Sul client, in una copia temporanea del worktree fuori dal checkout principale: typecheck node+web, ESLint con check-licenses e check-tokens, `vitest run` (143 file, 903 test), build di produzione, e2e `drm.spec.ts`, `tabs.spec.ts`, `features.spec.ts` e `themes.spec.ts` (39 test) passati.
