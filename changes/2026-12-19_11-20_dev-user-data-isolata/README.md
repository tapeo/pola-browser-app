## Change

L'app in sviluppo (`pnpm dev` / `pnpm start`) ora gira come `Pola Dev` con `userData` e `sessionData` propri (`Pola Dev`), così non condivide più cartella dati, partizioni/cookie e chiave Safe Storage con `/Applications/Pola.app`.

## Decisions

- Il default è deciso da `app.isPackaged`: pacchettizzata resta `Pola`; non pacchettizzata diventa `Pola Dev` in `<appData>/Pola Dev` (macOS `~/Library/Application Support/Pola Dev`). In dev `userData` e `sessionData` vengono impostati esplicitamente prima di `requestSingleInstanceLock()`, perché `app.setName()` da solo non sposta `userData`.
- Precedenza percorsi in `resolveRuntimeIdentity`: `--webauthn-self-check` (tmpdir) → `POLA_USER_DATA` (trim + `path.resolve`) → dev `<appData>/Pola Dev` → produzione invariata. E2E, `screenshots` e `clean:app` passano già `POLA_USER_DATA` e restano invariati.
- `scripts/patch-dev-app.mjs` (solo macOS) imposta `CFBundleName`/`CFBundleDisplayName` a `Pola Dev` e `CFBundleIdentifier` a `com.example.pola.dev`, usando `plutil`; `electron-builder` sovrascrive questi campi in `pnpm dist`, quindi la produzione resta `com.example.pola` / `Pola`. La chiave Keychain in dev diventa `Pola Dev Safe Storage`.
- Menu app e titolo della finestra principale usano `app.getName()`; i titoli UI `Pola settings` / `Welcome to Pola` restano invariati perché verificati dagli E2E.
- I vecchi dati in `~/Library/Application Support/Pola` eventualmente già corrotti dai lanci dev precedenti non vengono toccati: serve un ultimo login nell'app installata. In `Pola Dev` Cloud Sync può ancora scrivere nella cartella Drive `Pola` se si accede manualmente con lo stesso account.

## Files

- `src/app/main/runtime-paths.ts` (created)
- `src/app/main/runtime-paths.test.ts` (created)
- `src/app/main/index.ts` (modified)
- `scripts/patch-dev-app.mjs` (modified)
- `src/features/keybindings/main/index.ts` (modified)
- `src/features/shell/main/index.ts` (modified)
- `README.md` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (101 file, 675 test) verdi su Linux.
- `pnpm e2e` non eseguibile in questo ambiente (manca `libgtk-3.so.0`); da rilanciare su macOS insieme alla prova manuale `pnpm dev` accanto a `/Applications/Pola.app`.
