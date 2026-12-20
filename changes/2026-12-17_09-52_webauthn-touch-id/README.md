## Change

Primo passo del piano passkey/Touch ID su Electron 45: nuova feature `webauthn` che configura l'autenticatore Touch ID nativo (`app.configureWebAuthn`) sui build firmati con l'entitlement giusto, con il selettore account nella sidebar per le passkey discoverable. Documenta inoltre il problema del login passkey di App Store Connect (iframe cross-origin) e la soluzione verificata con prototipo nativo, poi rimosso dal codice.

## Decisions

- Touch ID usa l'API nativa di Electron 45 (`app.configureWebAuthn({ touchID: { keychainAccessGroup } })`), non un helper esterno. Si attiva solo se all'avvio l'eseguibile firmato dichiara in `keychain-access-groups` un gruppo che finisce in `.webauthn`, letto con `codesign -d --entitlements :- <process.execPath>`; build ad-hoc e dev restano spente (`available: false`).
- Lo stato arriva al renderer in `ViewState.webauthn`; le scelte passano dai comandi `webauthn.selectAccount` e `webauthn.cancelAccount` con `promptId`. Una richiesta alla volta in coda (`waiting`), la callback va chiamata una volta sola in `finally` con un `credentialId` valido o `null`, e `profile.deleted` annulla le richieste di quel profilo.
- Prototipo passkey in iframe (verificato e poi rimosso dal repo):
  - Electron 45 non può servire il login passkey di App Store Connect con le sue API: `platformPasskeys` usa `ASAuthorizationController` con API app e rifiuta gli iframe cross-origin (`IsSameOriginWithAncestors` e `client_data.cross_origin`); il fallback Touch ID di Chromium supporta gli iframe ma ha solo credenziali device-bound proprie, non la passkey Apple ID in iCloud Keychain.
  - La soluzione verificata: build firmata con profilo di sviluppo/Developer ID per l'App ID e entitlement `com.apple.developer.web-browser.public-key-credential` (richiesta ad Apple; testato col profilo `com.example.pola`), addon N-API Objective-C++ nel main process con `ASPublicKeyCredentialClientData` (`origin`, `topOrigin`, `crossOrigin`), `ASAuthorizationWebBrowserPlatformPublicKeyCredentialProvider` e `ASAuthorizationController` ancorato all'`NSWindow` del `BrowserWindow`; shim nel main world di tutti i frame per `navigator.credentials.get/create` che inoltra al main (validando `senderFrame.origin`, `top.origin` e `rpId`) e ricostruisce il credential con i prototipi `PublicKeyCredential`/`AuthenticatorResponse`.
  - La pagina Apple (`idmsa.apple.com` in iframe dentro `appstoreconnect.apple.com`, `rpId = apple.com`) chiede `extensions: { largeBlob: { read: true } }`. `extensionData` nel POST `verify/device/key` è il blob JSON `com.apple.gs.passkey.device.trust.idmsws` restituito da `getClientExtensionResults().largeBlob.blob`: bisogna impostare `assertionRequest.largeBlob` in lettura (`ASAuthorizationPublicKeyCredentialLargeBlobAssertionInput`), leggere `assertion.largeBlob.readData` dalla risposta e restituirlo allo shim come `{ largeBlob: { blob: ArrayBuffer } }`. Senza `extensionData` Apple risponde 400 (`-900030` "browser needs to be updated" oppure `-320043` "Can't verify your account"); con `largeBlob` in lettura il login è riuscito (blob di 472 byte, `readData` 628 base64).
  - `topOrigin` in `clientDataJSON`: Safari lo omette e funziona, Chrome lo include; non è obbligatorio. `clientDataJSON` senza `topOrigin` non è la causa degli errori.
  - I 503 sul challenge `/verify/device/key/challenge` sono temporanei/lato Apple e colpiscono anche Chrome/Safari; `-320043` è un rifiuto account/transitorio (capitato anche a Safari prima del login riuscito). Le callback delegate dell'addon devono aprire un `napi_handle_scope` prima di risolvere la promise N-API.
  - Codice del prototipo e flag `NIDO_WEBAUTHN_EXPERIMENT`/`NIDO_WEBAUTHN_NATIVE`, shim e addon sono stati rimossi dopo la verifica: il codice spedito resta solo la feature Touch ID. Per il rilascio: la strada è valida per una build Developer ID firmata e notarizzata distribuita via DMG (non serve l'App Store), ma serve l'entitlement browser concesso da Apple sull'App ID e un provisioning profile per quell'App ID; `app.nido.browser` oggi non ce l'ha. Dettagli in `README.md` (sezione Passkeys and Touch ID).
- `platformPasskeys` di Electron resta fuori dal codice spedito; la feature spedita configura solo Touch ID se presente l'entitlement.
- UI in inglese come il resto dell'app; testo del prompt Touch ID lasciato al default di Electron.

## Files

- `src/features/webauthn/main/index.ts` (created)
- `src/features/webauthn/main/entitlements.ts` (created)
- `src/features/webauthn/main/selection.ts` (created)
- `src/features/webauthn/main/entitlements.test.ts` (created)
- `src/features/webauthn/main/selection.test.ts` (created)
- `src/features/webauthn/renderer/index.ts` (created)
- `src/features/webauthn/renderer/WebAuthnAccountChooser.tsx` (created)
- `src/shared/common/types.ts` (modified)
- `src/app/main/features.ts` (modified)
- `src/app/renderer/sidebar/Sidebar.tsx` (modified)
- `src/app/renderer/sidebar/sidebar.css` (modified)
- `eslint.config.mjs` (modified)
- `docs/architecture.md` (modified)
- `README.md` (modified)

## Verification

Sul Mac: `pnpm typecheck`, `pnpm lint`, `pnpm test` (39 file, 229 test) passati dopo la rimozione del prototipo. Il prototipo firmato con Apple Development e profilo `com.example.pola` ha completato il login App Store Connect (`largeBlob.readData` 628 base64, redirect a `https://appstoreconnect.apple.com/`); riproduce lo stesso comportamento di Safari/Chrome con `extensionData` e `largeBlob`.
