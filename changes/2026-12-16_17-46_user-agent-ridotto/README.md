## Change

Lo User-Agent perde la versione completa di Chromium e diventa la forma ridotta di Chrome (`Chrome/<major>.0.0.0`), e `app.userAgentFallback` viene impostato prima di `app.whenReady()`.

## Decisions

- `cleanUserAgent()` usa la major di Chromium (`process.versions.chrome.split('.')[0]`, fallback `156`), mai la versione di Electron, e formatta `Chrome/<major>.0.0.0` su macOS, Windows e Linux (macOS resta `10_15_7`, congelato per UA Reduction).
- `app.userAgentFallback = cleanUserAgent()` è in cima a `src/app/main/index.ts` (dopo `app.setName('Nido')`), non più in `registerProfiles`.
- `profileSession.setUserAgent(cleanUserAgent())` resta in `getSession`: niente `webContents.setUserAgent` (svuota `Sec-CH-UA`) e niente `onBeforeSendHeaders` su `Sec-CH-UA`.
- Client Hints (`Sec-CH-UA`, `navigator.userAgentData`) restano quelli nativi di Electron/Chromium: `"Chromium"` + GREASE, senza `"Google Chrome"`. Non toccarli salvo un blocco riproducibile su un dominio specifico.

## Files

- `src/features/profiles/main/index.ts` (modified)
- `src/app/main/index.ts` (modified)

## Verification

- On the client (synced copy): `npm run typecheck`, `npm run lint`, `npm test` (27 passed).
- Not checked live: header `httpbin.org/headers` / browserleaks Client Hints, Google Sign-In, Chrome Web Store, Widevine.
