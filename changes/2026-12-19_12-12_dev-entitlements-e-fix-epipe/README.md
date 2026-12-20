## Change

Risolto il crash `EPIPE` del main process nel native messaging quando l'host nativo termina subito, e aggiornato `scripts/patch-dev-app.mjs` per firmare `Electron.app` in dev con Developer ID, provisioning profile ed entitlement passkey (`com.apple.developer.web-browser.public-key-credential`) così da superare i Parent Launch Constraints di macOS AMFI per `PasswordManagerBrowserExtensionHelper` (iCloud Passwords), con fallback pulito su macchine senza certificato/profilo o con portachiavi bloccato.

## Decisions

- **Robustezza EPIPE (`patches/electron-chrome-extensions@4.10.0.patch`, CJS + ESM)**:
  - Listener `error` su `process.stdin`, `process.stdout` e `process.stderr` subito dopo `spawn()`, e logging di `code` e `signal` su `exit`.
  - In `send()`, distinzione tra stato non connesso (accoda in `pending`) e stato connesso con processo uscito o `stdin` non scrivibile (`exitCode`, `signalCode`, `killed`, `destroyed`, `writableEnded`, `!writable`), chiamando `destroy('Native host has exited.')`.
  - `stdin.write(buffer, callback)` protetto con callback d'errore e `try/catch`; in `launch()` il flush di `pending` si interrompe se `this.destroyed` diventa `true`.
  - `destroy()` svuota `this.pending` e rigetta un eventuale `sendAndReceive()` pendente invece di lasciarlo appeso.
- **Strategia dev signing e Bundle ID (`scripts/patch-dev-app.mjs`)**:
  - Il provisioning profile Developer ID (`POLA_PROVISIONING_PROFILE`, letto dall'ambiente o da `~/.config/pola/private.env`) è vincolato a `TEAMID0000.com.example.pola`. Quando profilo valido, identità `Developer ID Application: Example Developer (TEAMID0000)` (selezionata via SHA-1 per evitare ambiguità su certificati duplicati nel portachiavi) e portachiavi sbloccato sono disponibili, `patch-dev-app.mjs` imposta `CFBundleName`/`CFBundleDisplayName` a `Pola Dev` e `CFBundleIdentifier` a `com.example.pola`, copia `Contents/embedded.provisionprofile` e firma bottom-up framework/librerie, helper `.app` (con `resources/entitlements.mac.plist`), `Electron.app` (con `resources/entitlements.mac.release.plist`, Hardened Runtime `--options runtime --timestamp=none`) e `build/native/webauthn_native.node`.
  - L'isolamento dati dev resta intatto: `src/app/main/runtime-paths.ts` dipende da `app.isPackaged`, quindi `userData`/`sessionData` restano `~/Library/Application Support/Pola Dev`, il Safe Storage resta `Pola Dev Safe Storage`, `SingletonLock` è separato da `/Applications/Pola.app`, `Electron.app` non dichiara `CFBundleURLTypes` (`http`/`https`) e `default-browser` resta disabilitato quando `!app.isPackaged`.
  - Fast path idempotente: se `Electron.app` è già firmato validamente con Team ID, profilo, icona ed entitlement attesi (`codesign --verify --deep --strict`), `patch-dev-app.mjs` non rifirma (mantenendo la firma valida anche con portachiavi bloccato via SSH).
  - Fallback pulito: se mancano profilo/identità, se il portachiavi è bloccato e il bundle non è ancora firmato, o con `POLA_DEV_SIGN=0`, rimuove `embedded.provisionprofile`, usa `CFBundleIdentifier = com.example.pola.dev` e non fa fallire `postinstall` o `pnpm dev`.
  - WebAuthn in dev: con l'entitlement `com.apple.developer.web-browser.public-key-credential` e `build/native/webauthn_native.node` (compilato da `pnpm dev`/`pnpm start`), dev attiva `mode: 'native'` coerentemente con release (e ricade su `off` se l'addon manca).
- **Pulizia `pnpm dist` (`scripts/vmp-sign.mjs`)**: poiché `electron-builder.yml` copia `electronDist: node_modules/electron/dist`, `afterPack` rimuove un eventuale `Contents/embedded.provisionprofile` ereditato da dev quando la build non ha `mac.provisioningProfile` configurato (`pnpm dist`), senza toccare `pnpm release:build`.

## Files

- `patches/electron-chrome-extensions@4.10.0.patch` (modified)
- `pnpm-lock.yaml` (modified)
- `scripts/patch-dev-app.mjs` (modified)
- `scripts/patch-dev-app.d.mts` (created)
- `scripts/patch-dev-app.test.ts` (created)
- `scripts/vmp-sign.mjs` (modified)
- `e2e/tests/features.spec.ts` (modified)
- `README.md` (modified)
- `docs/architecture.md` (modified)
- `changes/2026-12-19_12-12_dev-entitlements-e-fix-epipe/README.md` (created)

## Verification

- Sul Mac client (`corami sync flush`):
  - `pnpm install` + `pnpm install --frozen-lockfile`: verdi (`patch_hash` aggiornato in `pnpm-lock.yaml`, patch applicata senza warning).
  - `pnpm typecheck`: verde.
  - `pnpm test`: 102 file, 681 test verdi (inclusi i 6 test unit in `scripts/patch-dev-app.test.ts`).
  - `pnpm build`: verde (`webauthn_native.node` + main/preload/renderer).
  - `playwright test -c e2e/playwright.config.ts e2e/tests/features.spec.ts -g "native messaging"`: 2/2 verdi (`framing, UTF-8 and service worker keepalive` 37.8s + `immediate host exit handles EPIPE without crashing` 1.3s).
  - `pnpm lint`: 1 errore preesistente in un file non toccato (`src/features/themes/renderer/useThemeStyles.ts:97:22`); `check-licenses.mjs`, `check-tokens.mjs` e `eslint` sui file toccati verdi.
- Firma dev live sul Mac client (`node scripts/patch-dev-app.mjs` con login keychain sbloccato): `Electron.app` firmato `Developer ID Application: Example Developer (TEAMID0000)` con TeamIdentifier `TEAMID0000`, `CFBundleIdentifier com.example.pola`, `embedded.provisionprofile` presente ed entitlement `com.apple.developer.web-browser.public-key-credential=true`; `codesign --verify --deep --strict` verde.
- Avvio di `electron-vite preview` con il bundle firmato: `PasswordManagerBrowserExtensionHelper` parte con padre l'Electron dev (nessuna `AMFI: Launch Constraint Violation`), scambia `connectNative` (`send { cmd: 14 }` -> `receive { cmd: 14, capabilities }` e successive query) senza `write EPIPE` né crash del main process. Il portachiavi va sbloccato una volta per la firma (`security unlock-keychain`), poi il fast path idempotente riusa il bundle firmato.
