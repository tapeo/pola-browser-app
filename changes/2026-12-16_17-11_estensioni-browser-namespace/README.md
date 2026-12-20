## Change

Fix delle estensioni Chrome scritte con lo spazio nomi `browser` (uBlock Origin Lite non funzionava: il service worker andava in errore su `browser.commands.onCommand`).

## Decisions

- Electron espone le API core sia come `chrome` sia come `browser`, ma `browser` resta l'oggetto core e non riceve le API aggiunte da `electron-chrome-extensions` (`commands`, `action`, `webRequest`, `windows`, ...). uBlock Origin Lite e uBlock Origin classico usano `browser.*` e andavano in errore all'avvio.
- Nuovo preload `src/features/extensions/preload/compat.ts` registrato su ogni sessione profilo per `service-worker` e per i frame `chrome-extension://**`: in un microtask riporta `globalThis.browser = globalThis.chrome`, così l'alias punta all'oggetto arricchito (o viene arricchito dalle preload successive).
- Con l'alias attivo il service worker di uBlock Origin Lite parte, il popup risponde (`getFilteringMode`), le 6 ruleset DNR sono attive e le richieste pubblicitarie vengono bloccate (DNR funziona in Electron; i test precedenti lo disattivavano registrando `session.webRequest` nel main).
- Nota: gli eventi `chrome.commands.onCommand` esistono ma Electron non emette scorciatoie delle estensioni.

## Files

- `src/features/extensions/preload/compat.ts` (creato)
- `electron.vite.config.ts` (entry preload `extensionsCompat`)
- `src/features/extensions/main/index.ts` (registrazione preload compatibilità)
- `e2e/tests/features.spec.ts` (test service worker con namespace `browser`)
- `README.md` (limiti estensioni aggiornati)
