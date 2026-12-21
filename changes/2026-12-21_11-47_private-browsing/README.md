## Change

Navigazione privata nella finestra unica: uno spazio privato effimero apre tab in una partizione Electron in memoria (`private:<id>`) cancellata alla chiusura, senza scritture su history, suggestions, statistics, downloads history, `state.json` o cloud sync.

## Decisions

- Profilo sentinella `private` in `src/shared/common/profiles.ts` (`PRIVATE_PROFILE_ID`, `isPrivateProfileId`, `privateProfile`), mai aggiunto alla slice `profiles`; `getProfile('private')` restituisce il profilo sintetico, `getProfiles()` resta solo persistente.
- Sessione privata in `profiles/main`: partizione non persistente, `endPrivateSession()` emette `profile.session-ended` e chiama `closeAllConnections`, `clearStorageData`, `clearCache`, `clearAuthCache`, `clearHostResolverCache`; la prossima sessione usa una nuova partizione.
- Spazio privato unico (`Space.private: true`, `defaultProfileId: 'private'`, nome `Private`, icona maschera) in `spaces`: solo tab `regular`, niente pin/essential/folder/profile switch/unload/clean; ultimo tab chiuso o `private.closeSession` rimuove spazio e view e chiude la sessione; `stopSpacesFeature` ripulisce al quit.
- Comandi: `private.newTab` (File menu, `Shift+Cmd+N`; `Ctrl+Shift+N` su Windows) e `private.openUrl` in `navigation`, `private.closeSession` in `spaces`; voci nei menu contestuali pagina e spazio. `navigation` ora può importare `spaces` (aggiornati `eslint.config.mjs` e `docs/architecture.md`).
- `Store` supporta `SliceDef.project(data)`; `serialize`, `readSlice` e il rilevamento cambi di `updateSlice`/`setSlice` usano la proiezione. `tabs`, `spaces` e `downloads` proiettano via i dati privati: niente `state.json`, niente envelope sync, nessun trigger `onChange`/debounce sync per cambi privati.
- Eventi `tab.navigated`, `tab.metadata-updated`, `navigation.submitted` portano `isPrivate`; `history`, `suggestions` e `statistics` li saltano (statistics non conta snapshot/favicon privati). Suggestions disabilitate nel New tab panel privato, `faviconForUrl` vuoto per `private`.
- Permessi privati in memoria per sessione (`privateRules`), azzerati su `profile.session-ended`, dialog con testo "until you close private browsing"; nessuna scrittura su `permissions.json`.
- Download privati funzionanti con driver esistenti e badge privato nella finestra Downloads; proiettati fuori da `state.json`; cancellati dalla lista e annullati se attivi su `profile.session-ended` (file salvato resta su disco).
- UI: banner `Private browsing` / `Data cleared on close` con chiusura in sidebar, badge maschera su tab/spazio privato, chip `Private` in UrlBar e New tab panel, placeholder/bordo privato, titolo titlebar Windows; CSS con soli token tema (`--profile-purple`, fill, separatori).
- Estensioni escluse dalla sessione privata (`profile.session-created` ignorato per `private`).

## Files

- `src/shared/common/profiles.ts`, `profiles.test.ts`, `types.ts`, `icons.ts` (modified)
- `src/shared/main/store.ts`, `store.test.ts` (modified)
- `src/features/profiles/main/index.ts` (modified)
- `src/features/tabs/main/index.ts`, `manager.ts`, `state.ts`, `state.test.ts` (modified/created)
- `src/features/spaces/main/index.ts`, `state.ts`, `state.test.ts`, `tabContextMenu.ts`, `tabContextMenu.test.ts` (modified)
- `src/features/spaces/renderer/SpacesFooter.tsx`, `TabRow.tsx`, `SpaceTree.tsx` (modified)
- `src/features/navigation/main/index.ts`, `renderer/NewTabPanel.tsx`, `renderer/UrlBar.tsx`, `renderer/openTabs.ts`, `renderer/openTabs.test.ts` (modified)
- `src/features/history/main/index.ts`, `suggestions/main/index.ts`, `statistics/main/index.ts` (modified)
- `src/features/permissions/main/index.ts`, `extensions/main/index.ts` (modified)
- `src/features/downloads/main/index.ts`, `main/projection.ts`, `main/projection.test.ts`, `renderer/DownloadsWindow.tsx` (modified/created)
- `src/features/keybindings/main/index.ts`, `shared/platform.win32.ts`, `shared/platform.test.ts` (modified)
- `src/app/main/features.ts`, `src/app/renderer/sidebar/Sidebar.tsx`, `sidebar.css`, `newtab.css`, `downloads.css` (modified)
- `eslint.config.mjs`, `README.md`, `docs/architecture.md`, `docs/keybindings.md`, `docs/design.md` (modified)
- `e2e/tests/private-browsing.spec.ts` (created)

## Verification

- Client, copia temporanea su `/tmp` (checkout principale non toccato): `pnpm typecheck`, `pnpm lint`, `pnpm test` (138 file, 874 test) e `pnpm build` passati.
- `pnpm exec playwright test -c e2e/playwright.config.ts tests/private-browsing.spec.ts`: 2/2 passati.
- Suite e2e completa con `POLA_GOOGLE_CLIENT_ID`/`POLA_GOOGLE_CLIENT_SECRET` di test: 72/73 passati; fallisce solo `e2e/tests/updater.spec.ts` perché il manifest fixture `1.0.2` è più vecchio dell'app `1.0.4` (test già disallineato sulla base).
