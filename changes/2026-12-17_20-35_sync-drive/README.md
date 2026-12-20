## Change

Aggiunge la sincronizzazione su Google Drive in stile Pola Browser: snapshot delle slice condivisibili verso `Nido/nido-sync.json.gz` nel Drive dell'utente, OAuth PKCE su loopback, conflitto con prompt, download con staging e riavvio, sezione Settings › Cloud sync.

## Decisions

- Feature unica `src/features/sync` (main/renderer/shared, niente preload), dipendenza dichiarata solo da `shell`; legge le slice condivisibili via `Store.listSlices()`/`Store.readSlice()` senza importare le altre feature. È ultima in `src/app/main/features.ts` così ogni slice è già registrata quando `registerSync` applica il pending.
- Viaggiano solo `profiles`, `tabs`, `spaces`, `themes`, `panel` e `settings` (senza `downloadDir`), più i file tema utente validi in `themes/` (mai `theme.schema.json`) e `keybindings.json`. Restano locali `permissions`, `extensions`, `window`, `downloads`, `media`, `onboarding`, `appearance`, `suggestions.json`, `statistics.json`, `Partitions/`, `Extensions/store`.
- Formato: gzip di un inviluppo JSON `format: 'nido-sync'`, `formatVersion: 1`, `contentHash` (sha256 su `{slices, files}`), `slices` in `{ v, data }` come `state.json`. Applicare = scrivere `state.json`, quindi `version`/`migrate`/zod dello store restano l'unico strato di compatibilità. Formato o slice più nuovi → rifiuto (`File created by a newer version of Nido`), sia in download sia in upload.
- Conflitto: decisione pura in `conflict.ts`; last-writer-wins con prompt (`Cancel` / `Use This Computer` / `Use Remote`, via `showMessage` su finestra null); stesso hash = noop; prima installazione senza `state.json` e senza remoto già conosciuto (`lastKnownRemoteModifiedAt` nullo) = download automatico, altrimenti conflitto; dopo un conflitto l'auto-sync resta in pausa finché non arriva un'azione manuale (`sync.now`/`upload`/`download`) o un nuovo avvio.
- Download: valida tutto in memoria, ripara i riferimenti orfani (`repairReferences`), scrive `state.pending-sync.json` atomicamente, salva i campi pending in `sync.json`, fa `store.flush()` e `repo.flush()`, poi `app.relaunch()` + `app.exit(0)`. Allo start successivo `applyPending` gira nel setup di `sync` prima di `store.load()`: rivalida contro gli schema registrati, copia `state.json` in `state.pre-sync.json`, rinomina il pending, scrive `themes/*.json` e `keybindings.json`, azzera il pending; su errore cancella il pending e lascia lo stato locale intatto.
- `sync.json` è uno `Store` proprio della feature (slice `settings` e `account`), mai nel payload; i token sono un blob JSON cifrato con `safeStorage.encryptString` (se non disponibile restano solo in memoria con `storeTokens`/`readTokens`).
- Auth: Authorization Code + PKCE S256 su `http://127.0.0.1:0/callback` (server `node:http`, timeout 120 s), URL aperto con `shell.openExternal`, scope `drive.file openid email profile`, nessun client secret. Refresh 5 minuti prima di `expiresAt` e una volta su 401 (`DriveClient` ritenta con `force=true`); `invalid_grant` → sessione scaduta, token cancellati, sync disattivato. Sign-out con conferma, revoca best-effort e pulizia account.
- Client id: placeholder vuoto in `src/features/sync/shared/config.ts`, override con `NIDO_GOOGLE_CLIENT_ID`. Senza client id "Sign in" è disabilitato e la sezione dice `Google sign-in is not set up in this build.` — il client OAuth Google "Desktop app" va creato dal proprietario.
- Nessuna crittografia applicativa: il file è gzip in chiaro nel Drive dell'utente e i testi UI lo dicono (non si ripete il claim "encrypted" della landing di Pola).
- Trigger: sync ritardata di 1,5 s allo start se abilitato e connesso; debounce 3 s su `store.onChange` filtrato sulle slice sincronizzate; `sync.now`/`upload`/`download` manuali; single-flight con una sola modalità in coda; `flushBeforeQuit()` senza dialoghi con tetto 2 s. `before-quit` in `src/app/main/index.ts` è ora asincrono una volta sola (stop feature, `store.flush()`, flush sync, poi `app.quit()`).
- Testi UI/dialoghi in `src/features/sync/shared/texts.ts` (inglese). E2E: hook in `__nidoE2E` `setSyncTransport`, `setSyncAuthState`, `clearSyncTestState`; chiudere sempre con `clearSyncTestState()` prima di `app.close()`.
- `README.md`: rimossa "sync" dai Known limits, aggiunta la voce Cloud sync (con la nota "stored unencrypted"). `eslint.config.mjs` e `docs/architecture.md` aggiornati con la feature `sync`, il grafo e la sezione Cloud sync.

## Files

- `src/shared/main/store.ts` (modified)
- `src/shared/main/store.test.ts` (modified)
- `src/shared/common/types.ts` (modified)
- `src/shared/renderer/ui/components.tsx` (modified)
- `src/features/sync/shared/{types,config,schema,scope,texts}.ts` (created)
- `src/features/sync/shared/{scope,schema}.test.ts` (created)
- `src/features/sync/main/{store,tokens,oauth-server,google-auth,drive,payload,conflict,apply,engine,index}.ts` (created)
- `src/features/sync/main/{store,tokens,google-auth,drive,payload,conflict,apply,engine}.test.ts` (created)
- `src/features/sync/renderer/{CloudSyncSection.tsx,useCloudSync.ts,index.ts}` (created)
- `src/app/renderer/settings/Settings.tsx` (modified)
- `src/app/main/{features.ts,index.ts}` (modified)
- `eslint.config.mjs`, `docs/architecture.md`, `README.md` (modified)
- `e2e/tests/cloud-sync.spec.ts` (created)

## Verification

- Sul client: `pnpm typecheck`, `pnpm test` (459 test), `pnpm lint`, `pnpm build`, `pnpm e2e` (60 test) — tutti verdi.
