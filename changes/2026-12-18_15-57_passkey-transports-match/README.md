## Change

Il login passkey di App Store Connect torna all'addon nativo: la policy non manda più a Chromium un `get` solo perché gli `allowCredentials` dichiarano trasporti cross-platform (`usb`/`nfc`), ma confronta gli ID richiesti con le passkey di piattaforma che macOS ha per quell'`rpId`.

## Decisions

- Causa: il client Apple costruisce `allowCredentials` dai `keyHandles` con il default `transports: ["usb", "nfc"]` (`u || ["usb","nfc"]` in `home-*.js`/`app-message.js`), anche per la passkey Apple ID in iCloud Keychain; il server non manda `transports`. La vecchia regola di passthrough vedeva solo trasporti senza `internal`/`hybrid` e mandava il `get` a Chromium, che nell'iframe `idmsa.apple.com` dentro `appstoreconnect.apple.com` rifiuta con `NotAllowedError: The 'publickey-credentials-get' feature is not enabled in this document...`.
- La policy aggiunge la decisione `native-if-platform-match` per `get` con `allowCredentials` non vuoto e solo trasporti cross-platform; il controllo della challenge vuota viene prima della sonda. Hints `security-key`, create `cross-platform`, related origins e mediation `conditional` restano a Chromium.
- L'addon esporta `platformCredentialIds(rpId, requestAuthorization)` con `ASAuthorizationWebBrowserPublicKeyCredentialManager` (macOS 13.3+, sotto l'entitlement browser già richiesto): legge `authorizationStateForPlatformCredentials`, chiede l'autorizzazione una tantum solo se `requestAuthorization` è true e lo stato è `notDetermined`, poi con stato `authorized` elenca `platformCredentialsForRelyingParty:` e converte i `credentialID` in base64url senza padding. Stati: `authorized`, `denied`, `notDetermined`, `unsupported` (pre-13.3 o export assente nell'addon caricato); risolve sempre senza lanciare errori.
- `native-handler.ts` chiama `platformCredentialIds` solo per `native-if-platform-match`, passando `activeTabMatchesSender` come `requestAuthorization` (solo la tab attiva può far comparire il prompt di sistema) e trattando timeout di 2 s, errori o risposte non valide come `unsupported`.
- `resolvePlatformMatch(allowIds, list)`: con stato `authorized` va all'addon se un ID richiesto coincide con un ID di piattaforma (confronto dopo normalizzazione base64url senza padding, `+/` → `-_`), altrimenti a Chromium; con elenco vuoto va a Chromium; con qualsiasi altro stato va all'addon, perché i transports sono solo suggerimenti e Chromium in un iframe cross-origin può fallire.
- Causa reale dell'errore nel profilo utente: l'estensione Bitwarden Password Manager inietta `content/fido2-page-script.js` nel main world di tutti i frame e assegna `navigator.credentials.get = getWebAuthnCredential` come proprietà propria dell'istanza, shadowando il `patchedGet` che lo shim installa sul prototipo. Il wrapper Bitwarden, quando il fallback verso il browser scatta, chiama la funzione nativa catturata prima dello shim: la richiesta non arriva mai a `pola:webauthn:perform` e Chromium rifiuta con l'errore Permissions Policy. Lo shim ora definisce `get`/`create` come proprietà propria di `navigator.credentials` con `writable: false` (oltre al prototipo), sostituendo un eventuale wrapper già iniettato e impedendo a un'estensione di sovrascriverlo dopo.
- Limite documentato: una security key usata in un iframe cross-origin passa ancora da Chromium e può ricevere lo stesso errore Permissions Policy. uBlock Origin Lite non tocca `publickey-credentials-get` (blocca solo `idmsa.apple.com/appleauth/jslog` e aggiunge un header `Permissions-Policy` per altre cinque funzionalità).

## Files

- `src/features/webauthn/native/webauthn_native.mm` (modified)
- `src/features/webauthn/main/native.ts` (modified)
- `src/features/webauthn/main/native-handler.ts` (modified)
- `src/features/webauthn/main/policy.ts` (modified)
- `src/features/webauthn/main/policy.test.ts` (modified)
- `docs/architecture.md` (modified)
- `changes/2026-12-17_23-59_passkey-native-release/README.md` (modified)
- `changes/2026-12-18_15-57_passkey-transports-match/README.md` (created)

## Verification

- `pnpm build:native` sul Mac (addon arm64 con il nuovo export).
- Addon caricato in Electron sul Mac: `platformCredentialIds('apple.com', false)` risolve `{"state":"notDetermined","ids":[]}` in 210 ms.
- `pnpm typecheck`, `pnpm lint`, `pnpm test` (96 file, 625 test) sul Mac; in Electron reale il nuovo shim espone `get` come proprietà propria non scrivibile (`writable: false`) nel frame `idmsa` e l'assegnazione di un wrapper viene ignorata.
- Riprodotto il profilo reale in una copia temporanea con le estensioni caricate: `navigator.credentials.get` nel frame `idmsa` aveva come proprietà propria `getWebAuthnCredential` di Bitwarden, mentre sul prototipo c'era `patchedGet`; il click su "Sign in with Passkey" apriva i popout FIDO2 di Bitwarden e non arrivava a `pola:webauthn:perform`.
- Verificato sulla build di release firmata 1005 (commit `ed42a56`): login App Store Connect con "Sign in with Passkey" riuscito; il log diagnostico ha registrato `origin https://idmsa.apple.com`, `topOrigin https://appstoreconnect.apple.com`, `rpId apple.com`, `largeBlob.read`, `decision native` e nessun popout FIDO2 di Bitwarden. Un tentativo precedente aveva ricevuto 503 su `/verify/device/key/challenge` (transitorio lato Apple).
- Non verificati in questo giro: il prompt macOS di autorizzazione (il login riuscito aveva `allowCredentials` vuoto e non è passato da `platformCredentialIds`) e una security key USB in iframe cross-origin.
