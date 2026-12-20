## Change

Ottimizzati avvio, cambio tab e costo per frame dei preload per ridurre il divario con Ardia:

- bootstrap: entrypoint minimo `src/app/main/entry.ts` che chiama `enableCompileCache()` prima del chunk `bootstrap`; feature `suggestions`, `statistics`, `history` differite con `deferred` + `setImmediate`.
- identità profilo: `startProfiles()` non attende più l'estensione identity sul percorso critico; attesa deterministica del marker del service worker (timeout 3 s) al posto del `delay(100)`; finché le regole DNR non sono attive, i client hint a bassa entropia (`sec-ch-ua*`) sono applicati via `webRequest.onBeforeSendHeaders`, poi il listener viene rimosso. In `loadInitial()` non si attende più `ensureIdentityReady()`.
- WebAuthn: cache entitlements condivisa in `appData/com.example.pola/webauthn-entitlements.json` (niente `codesign` per ogni profilo nuovo).
- temi/appearance/keybindings: schema JSON del tema e guide differiti nel timer; rimossa la `refresh()` ridondante di appearance; menu e watcher keybindings in `setImmediate`.
- preload: `crx-mv2-preload` ristretto a `chrome-extension://**`, preload Chrome Web Store ristretto agli host dello store, `identity.js` solo su http/https.
- media: shim iniettato come prima ma senza `report()`/query DOM/interval/observer all'avvio; il lavoro parte solo quando compaiono media o metadata.
- tab: `WebContentsView` in pool sprecata (1 per profilo, creata solo con ≥2 tab, ritardo 120 ms, rilasciata quando restano ≤1 tab), bounds cachati, `focus`/hook/lastActiveAt in `setImmediate`, stack MRU caldo (K=2, grazia 10s) con riordino z-order ottimizzato, preferenze `page-favicon-updated` senza `executeJavaScript`.
- shell/comandi: `contentBounds` cachati e aggiornati sugli eventi finestra; parsing rapido senza zod per `tabs.create`/`tabs.activate`; rimosso `BrowserWindow.fromWebContents` dal handler `pola:command`; `onlyLoadAppFromAsar: true` nel packaging.
- statistics: rimosso il doppio listener `active-tab-changed`/`tab.activated` e `settleNow()` differito.
- estensioni: cache disponibilità file, niente `fs.existsSync` per ogni broadcast; `electron-chrome-extensions` e `electron-chrome-web-store` importati dinamicamente e setup profilo differito con `setImmediate`; `addTab`/`selectTab` iniziali protetti per non attivare tab in background.
- favicon: usati gli URL dell'evento `page-favicon-updated` prima del fallback DOM.
- protocollo interno: tentato `pola://` con codeCache, rimosso perché rallentava la sidebar di ~35 ms; resta `loadFile`.
- onboarding: apertura robusta anche se la finestra principale non è ancora visibile (era una race emersa con l'avvio più rapido).

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm e2e` (69/69) verdi.
- Benchmark Mac (Pola nuova ad-hoc build vs Pola 1.0.1 installata / Ardia, 12:20–12:32; macchina sotto carico, load average ~12, quindi valori assoluti rumorosi):
  - Cold launch: CDP ready 366,6 ms, sidebar 454,2, prima pagina DCL 589,1, paint 607,3 (Ardia: 231,6 / 525,9 / 542,3).
  - Warm launch: CDP ready 377,9 ms, sidebar 470,7, prima pagina DCL 595,8, paint 612,9 (Ardia: 212,8 / 469,7 / 496,9).
  - Nuova tab: comando 4,86 ms, DCL 69,0 ms, paint 84,7 ms (Ardia: 4,87 / 64,3 / 82,8).
  - Tab switch: comando 6,97 ms, first rAF 22,19 ms (Ardia: 0,87 / 21,2); con A/B vecchio/nuovo la regressione non è del nuovo build, il frame scheduling resta il limite Electron.
  - Speedometer 3.1 mediana 41,32 (build precedente 41,93, Ardia ~42,0); render 59,5–60,0 fps, JS 49–66 ms, DOM 101–115 ms.
  - RSS: idle 0 tab 631,4 MB (−12% vs Pola 1.0.1 720,6), 1 tab 723,3, 1 heavy 932,8, 10 tab 2170,8, dopo chiusura 9 tab 998,8; Ardia: 1135 / 1210 / 2885 / 1314.
  - Page load sostanzialmente invariato (Pola resta 1,4–5× più veloce di Ardia su DCL/Load).
