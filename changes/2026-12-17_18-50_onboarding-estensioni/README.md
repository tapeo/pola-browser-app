## Change

L'onboarding guadagna un quarto passo facoltativo, "Add extensions", che propone quattro estensioni consigliate da installare dal Chrome Web Store con un click su Add in ogni riga.

## Decisions

- Ordine dei passi in `src/features/onboarding/shared/steps.ts`: `import`, `theme`, `extensions`, `default-browser`; `WELCOME_STEP_COUNT = 4`. Titolo `Add extensions`, nota su Chrome Web Store, profili e Settings › Extensions; `WelcomeTourRow` aggiorna il sottotitolo.
- Estensioni offerte, in quest'ordine, in `src/features/onboarding/shared/recommendedExtensions.ts`: uBlock Origin Lite `ddkjiahejlhfcafbddmgiahcphecmpfh`, I still don't care about cookies `edibdbjcniadpccecjdfdjjppcpchdlm`, Dark Reader `eimadpbcbfnmbkopoojfekhnkhdbieeh`, Bitwarden `nngceckbapebfimnlniiiahkandclblb`. Niente loghi né icone di terze parti: righe di testo.
- uBlock Origin classico (MV2 `webRequest`) escluso: in Electron 45 non può filtrare la rete (vedi README). Privacy Badger escluso: duplica uBlock Origin Lite. Bitwarden incluso con il limite dichiarato nel sottotitolo (sblocco con l'app desktop non disponibile, native messaging non supportato).
- Nessuna preselezione e nessuna installazione silenziosa: ogni riga nasce con `Add`, il click è il consenso e non c'è il dialog nativo di conferma (`beforeInstall` non viene chiamato da `installExtension`). Stati riga da `extensionRowState`: `Add` → `Adding…` → `Added` (o `Try again` con sottotitolo rosso se il download fallisce); "Added" resta vero anche se `view.extensions` contiene l'id, quindi se l'estensione viene rimossa da Settings la riga torna `Add`.
- Nuovo comando `extensions.installFromStore` (`{ extensionId }` con regex `/^[a-p]{32}$/`, `profileId` opzionale con fallback al primo profilo come `extensions.openStore`) che chiama `installExtension` di `electron-chrome-web-store` sul profilo scelto, con `extensionsPath: extensionsStoreDir()`. Ritorna `StoreInstallResult` (`installed`, `already-installed`, `in-progress`, `failed`). `installing` in `sync.ts` espone `isInstalling`, `markInstalling` (timeout 60 s), `clearInstalling`; `handleExtensionLoaded` registra l'item e lo carica negli altri profili come per l'installazione da store page. L'install non passa da `runExclusive` (lo fa già `handleExtensionLoaded`).
- `onboarding` non importa nulla da `extensions`: usa `invoke('extensions.installFromStore')` e `view.extensions`, quindi il grafo ESLint e `docs/architecture.md` restano invariati. `StoreInstallResult` sta in `src/shared/common/types.ts`.
- Un'installazione in corso continua nel main se l'utente preme Continue o chiude la finestra. Se uBlock Origin Lite restasse inattivo dopo l'install da onboarding, avviare il service worker con `startWorkerForScope` (oggi non fatto, come per l'install da store page).
- `installFromStore.ts` nuovo file per tenere `sync.ts` sotto i 400 righe.

## Files

- `src/features/onboarding/shared/recommendedExtensions.ts` (created)
- `src/features/onboarding/shared/types.ts`, `steps.ts`, `steps.test.ts` (modified)
- `src/features/onboarding/renderer/ExtensionsStep.tsx` (created)
- `src/features/onboarding/renderer/extensionRowState.ts`, `extensionRowState.test.ts` (created)
- `src/features/onboarding/renderer/WelcomeTour.tsx`, `WelcomeTourRow.tsx`, `onboarding.css` (modified)
- `src/features/extensions/main/storeInstall.ts` (created)
- `src/features/extensions/main/sync.ts`, `index.ts` (modified)
- `src/shared/common/types.ts` (modified)
- `e2e/tests/onboarding.spec.ts` (modified)
- `docs/architecture.md`, `README.md` (modified)
- `changes/2026-12-17_18-50_onboarding-estensioni/README.md` (created)

## Verification

- Sul client: `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` e `pnpm exec playwright test -c e2e/playwright.config.ts tests/onboarding.spec.ts`.
