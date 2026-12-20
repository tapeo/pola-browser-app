## Change

Ripristina il login passkey di App Store Connect (passkey Apple ID in iframe cross-origin) e lo rende spedibile nella release: torna l'addon N-API Objective-C++ recuperato dal prototipo, con shim main-world, policy nel main e compilazione inclusa in build e release firmata.

## Decisions

- Modi all'avvio: `native` se darwin, macOS 14+, entitlement `com.apple.developer.web-browser.public-key-credential` true, addon caricato e `isSupported()`; altrimenti `touchID` se presente il gruppo `.webauthn`; altrimenti `off`. In `native` `app.configureWebAuthn` non viene chiamato, in `touchID` resta il selettore account in sidebar. Build dev/ad-hoc senza entitlement restano `off`.
- L'addon sta in `src/features/webauthn/native/webauthn_native.mm`, si compila con `scripts/build-webauthn-native.mjs` (`pnpm build:native`, incluso in `build`, `dist`, `dev` e `start` con `--if-missing`) usando `node-api-headers`, e finisce in `Contents/Resources/native/webauthn_native.node` via `extraResources`; in dev si carica da `build/native/`. Tutte le API AuthenticationServices sono sotto `@available(macOS 14.0, *)`, deployment target 13.0. Niente log di challenge, credential id, firme o blob (`largeBlob.readData` è un token di fiducia Apple).
- Shim e IPC: `pola:webauthn:perform` e `pola:webauthn:cancel` in `shared/contract.ts`; il preload installa lo shim con `contextBridge.executeInMainWorld` (bridge function in closure, nessun `postMessage`/`CustomEvent`, nessuna globale su `window`), solo se `--webauthn-mode=native` arriva da `additionalArguments` di tab e popup. Controlli nel preload isolato: `document.hasFocus()` e `document.permissionsPolicy/featurePolicy` per `publickey-credentials-get/create`; nel main: `senderFrame.origin/top.origin`, `rpId` con `tldts` (no IP né public suffix, salvo 127.0.0.1/localhost in http locale), solo tab attiva, una richiesta alla volta, annullamento su `AbortSignal`, navigazione, chiusura tab o finestra.
- Policy di passthrough a Chromium: origin non https salvo `localhost`/`127.0.0.1`, origin opachi, related origins con `rpId` diverso dall'host e non suo suffisso, create `cross-platform`, hints solo `security-key`, `mediation: 'conditional'`. Per un get con `allowCredentials` non vuoto in cui ogni voce ha `transports` senza `internal`/`hybrid` la decisione è `native-if-platform-match`: il main chiede all'addon le passkey di piattaforma per l'`rpId` e va all'addon se uno degli ID richiesti è tra queste, altrimenti a Chromium; se lo stato non è `authorized` (o l'elenco non è disponibile) va all'addon. Tutto il resto va all'addon, compreso `idmsa.apple.com` dentro `appstoreconnect.apple.com` con `rpId apple.com` e `crossOrigin: true`; `largeBlob.read` viene passato all'addon e restituito come `{ largeBlob: { blob } }`.
- Opzioni addon: `userVerification`, `attestation`, `excludeCredentials`; create con `credProps` (`rk: true`) e `largeBlob.support`; get con `largeBlob.read` e `largeBlob.write` restituisce `written: false`; create calcola `authenticatorData`, `publicKey` SPKI e algoritmo `-7` dal CBOR dell'attestation; lo shim ricostruisce prototipi `PublicKeyCredential`/`AuthenticatorResponse`, `getTransports`, `getAuthenticatorData`, `getPublicKey`, `getPublicKeyAlgorithm`, `toJSON` e i metodi statici (`isUserVerifyingPlatformAuthenticatorAvailable` true, `isConditionalMediationAvailable` false, `getClientCapabilities` coerente).
- Attivazione runtime: `getWebAuthnMode()` in `src/shared/main/web-authn-mode.ts` (letto da `tabs` per `additionalArguments` e da `app/main` per lo switch `--webauthn-self-check`, che usa una `userData` temporanea, stampa una riga JSON con `mode`, `reason`, `macOS` ed esce senza lock).
- `release.mjs`: `POLA_PROVISIONING_PROFILE` deve essere un Developer ID profile (`ProvisionsAllDevices`) per `TEAMID0000.com.example.pola` con `com.apple.developer.web-browser.public-key-credential` true (letto con `security cms -D` + `plutil`); verifica entitlement con `plutil` (application identifier, gruppo `.webauthn`, entitlement passkey true), addon in `Contents/Resources/native/` arm64/firmato/runtime/timestamp, self-check `mode: native`; la DMG continua a passare stapler e Gatekeeper.
- Limiti documentati: passkey in iCloud Keychain condivisi fra profili Pola e Safari; security key USB/NFC restano a Chromium; una security key in un iframe cross-origin passa comunque da Chromium e può ricevere lo stesso errore Permissions Policy; mediation `conditional` non supportata in `native`; frame `about:blank`/`srcdoc`/sandbox con origin opaco restano a Chromium.
- Il profilo Apple Development non basta per la release: serve il profilo Developer ID per `com.example.pola` (capability già concessa ad Apple con la richiesta della vecchia Pola Flutter); `release:prepare` richiede working tree pulito, i 156 file modificati preesistenti vanno committati a parte.

## Files

- `src/features/webauthn/native/webauthn_native.mm` (created)
- `src/features/webauthn/main/native.ts` (created)
- `src/features/webauthn/main/native-handler.ts` (created)
- `src/features/webauthn/main/policy.ts` (created)
- `src/features/webauthn/main/response.ts` (created)
- `src/features/webauthn/main/cbor.ts` (created)
- `src/features/webauthn/main/encoding.ts` (created)
- `src/features/webauthn/main/mode.ts` (created)
- `src/features/webauthn/main/index.ts` (modified)
- `src/features/webauthn/main/entitlements.ts` (modified)
- `src/features/webauthn/preload/index.ts` (created)
- `src/features/webauthn/preload/shim.ts` (created)
- `src/features/webauthn/shared/contract.ts` (created)
- `src/features/webauthn/shared/schema.ts` (created)
- `src/features/webauthn/main/*.test.ts` (created/modified)
- `src/features/webauthn/preload/shim.test.ts` (created)
- `src/shared/main/web-authn-mode.ts` (created)
- `src/shared/common/types.ts` (modified): `WebAuthnMode`, `WebAuthnView.mode`
- `src/app/main/index.ts` (modified): self-check, userData temporanea, mode hook
- `src/app/preload/tab.ts` (modified): import shim preload
- `src/features/tabs/main/manager.ts` (modified): `additionalArguments`, preload popup con feature
- `eslint.config.mjs` (modified): deps webauthn<->tabs
- `package.json`, `pnpm-lock.yaml`, `.gitignore`, `THIRD_PARTY_NOTICES.md` (modified): `tldts`, `node-api-headers`, `build:native`, `build`
- `scripts/build-webauthn-native.mjs` (created)
- `electron-builder.yml` (modified): `extraResources` addon
- `scripts/release.mjs` (modified): verifiche profilo, entitlement, addon, self-check
- `README.md`, `docs/architecture.md`, `docs/release.md` (modified)

## Verification

Sul server: `pnpm typecheck`, `pnpm lint`, `pnpm test` (89 file, 568 test) passati; build Linux della parte Electron. Sul Mac: addon compilato (arm64 Mach-O bundle, `isSupported()` true), verifica `contextBridge.executeInMainWorld` con argomenti funzione in preload sandbox. Verifica manuale sul Mac dopo `release:build`: login App Store Connect con passkey Apple ID fino alla dashboard, get/create su un sito di test e su un sito con passkey iCloud esistente, annullamento del foglio di sistema e chiusura tab con foglio aperto. Un 503 su `/verify/device/key/challenge` o `-320043` sono transitori lato Apple.
