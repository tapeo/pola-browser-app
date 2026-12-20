## Change

Le estensioni MV3 con `declarativeNetRequest` tornano a bloccare le richieste (uBlock Origin Lite) e l'identità Chrome dei profili resta attiva senza usare `session.webRequest`.

## Decisions

- In Electron qualsiasi listener su `session.webRequest` fa saltare il proxy rete delle estensioni (`MaybeProxyURLLoaderFactory`): niente più `webRequest.onBeforeSendHeaders`/`onHeadersReceived` in `profiles`.
- I Client Hints a bassa entropia (`sec-ch-ua`, `sec-ch-ua-mobile`, `sec-ch-ua-platform`) sono impostati da un'estensione MV3 interna e nascosta in `<userData>/InternalExtensions/chrome-identity` (`manifest.json`, `rules.json`, `sw.js`), con regole DNR `modifyHeaders` su `https://` e loopback (`localhost`, `127.0.0.1`, `[::1]`). I file si riscrivono solo se cambiano.
- Le regole DNR devono dichiarare `resourceTypes` espliciti: senza la condizione non corrispondono. Il service worker deve chiamare `chrome.declarativeNetRequest.updateEnabledRulesets` (Electron non abilita da solo le ruleset statiche `enabled: true` del manifest).
- L'estensione interna è caricata in ogni sessione profilo prima delle estensioni utente (`ensureIdentityReady` in `extensions/runtime`); `profiles.create` e `startProfiles` attendono che sia pronta. Non ha `action`, sta fuori da `Extensions/store` e non compare in Impostazioni › Estensioni.
- Gli header HTTP ad alta entropia (`Accept-CH`/`Critical-CH`) non vengono più inviati sul traffico; restano disponibili a JS via `navigator.userAgentData.getHighEntropyValues`. Verificare il login Google sul Mac prima di considerarli sufficienti.
- Le estensioni MV2 che bloccano con `chrome.webRequest` (uBlock Origin classico) non filtrano in Electron 45 / Chromium 156: la strada supportata è uBlock Origin Lite (MV3/DNR).

## Files

- `src/features/profiles/main/identity-extension.ts` (created)
- `src/features/profiles/main/identity-extension.test.ts` (created)
- `src/features/profiles/main/index.ts` (modified)
- `src/features/profiles/main/identity.ts` (modified)
- `src/features/profiles/main/identity.test.ts` (modified)
- `src/features/extensions/main/runtime.ts` (modified)
- `e2e/tests/features.spec.ts` (modified)
- `README.md` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (46 file, 289 test), `pnpm build`.
- E2E in Xvfb: nuovo test `extensions: DNR rules block requests while profile identity headers stay active`, `profiles: browser identity matches Chrome in headers and JavaScript`, `extensions: load unpacked folder and remove`, `extensions: on in every profile, off per profile, removed everywhere` passati.
- Con uBlock Origin Lite 2026.1214.1444 in Nido su `https://adblock.turtlecute.org/`: 83 blocked / 47 not blocked su 130.
- Nota: `extensions: MV3 service worker can use the browser namespace` falliva già sul HEAD precedente in questo ambiente Linux (preload dei service worker non applicati); non tocca questa modifica.
