## Change

Le sessioni dei profili presentano un'identità Google Chrome coerente: User-Agent ridotto, header `Sec-CH-UA*` e `navigator.userAgentData` (inclusi brand GREASE, `fullVersionList`, `formFactors` e metadati ad alta entropia) allineati a Chromium/Google Chrome, tab, popup e iframe compresi, più i segnali Chrome lato JavaScript (`window.chrome.loadTimes`, `csi`, `app`).

## Decisions

- `src/features/profiles/main/identity.ts` è l'unica fonte dell'identità: UA, brand list con algoritmo GREASE e shuffle di Chromium (seed = major version), `fullVersionList`, piattaforma, versione piattaforma (vuota su Linux come Chrome), architettura, bitness, `formFactors: ['Desktop']` e versione di sistema.
- `getSession()` centralizza i listener `webRequest` per sessione: `onBeforeSendHeaders` aggiunge gli header a bassa entropia (`Sec-CH-UA`, `Sec-CH-UA-Mobile`, `Sec-CH-UA-Platform`) su origini sicure o loopback e riscrive gli header noti già presenti; `onHeadersReceived` memorizza `Accept-CH`/`Critical-CH` per origine e invia anche gli header ad alta entropia richiesti dal sito, come Chrome. Electron non invia Client Hints di default.
- Un nuovo preload di frame (`src/features/profiles/preload/identity.ts`, entry `identity` in `electron.vite.config.ts`) è registrato sulla sessione con `registerPreloadScript({ type: 'frame' })`: vale anche per i popup con dimensioni, che non ricevono `tabPreloadPath()`. Legge i metadati dal main con IPC sincrono una volta per frame e li installa nel main world con `contextBridge.executeInMainWorld`, sostituendo `Navigator.prototype.userAgentData` (brands, mobile, platform, `getHighEntropyValues`, `toJSON`) e completando l'oggetto `window.chrome` con `loadTimes`, `csi` e `app`.
- Lo User-Agent, gli header e i metadati derivano dallo stesso `ChromeIdentity`; nessuna eccezione per dominio.

## Files

- `src/features/profiles/main/identity.ts` (created)
- `src/features/profiles/main/identity.test.ts` (created)
- `src/features/profiles/main/index.ts` (modified)
- `src/features/profiles/preload/identity.ts` (created)
- `electron.vite.config.ts` (modified)
- `e2e/tests/identity.spec.ts` (created)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`.
- `e2e/tests/identity.spec.ts` eseguito in Xvfb (con le librerie GTK locali): header, `navigator.userAgentData` e `window.chrome` coerenti.
- Confronto con Google Chrome 159 reale in Xvfb: stessi header, stessi brand GREASE/form factors, stessa risposta di login. La prova di accesso con un'email inesistente passa da «Couldn't sign you in — browser not secure» a «Couldn't find this account», come in Chrome.
- Verificato con `https://httpbin.org/headers` che gli header a bassa entropia arrivano di default e quelli ad alta entropia solo dopo `Accept-CH`.
- Login Google completo verificato manualmente dall'utente.
