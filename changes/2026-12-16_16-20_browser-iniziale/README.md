## Change

Prima versione funzionante di Nido, browser minimale su Electron/Chromium per macOS con spazi, cartelle, tab pinnati ed essenziali, profili isolati, pannello laterale a URL fisso, media/PiP, tab scaricabili, estensioni Chrome, download e scorciatoie modificabili.

## Decisions

- Stack: Electron 45 castLabs ECS `v45.5.0+wvcus` + electron-vite + React + zod; estensioni via electron-chrome-extensions 4.10.0 e electron-chrome-web-store 0.13.0 (entrambe MIT).
- Struttura: `src/features/<nome>/{main,preload,renderer,shared}`, API pubblica per livello, confini imposti da `eslint.config.mjs` (no-restricted-imports generato dal grafo). Downstream: `downloads` e `spaces` dipendono anche da `shell`; `keybindings` non importa funzionalità (resolver iniettato da `app/main`).
- Stato: slice per funzionalità in `state.json` con backup atomico; posizioni dei tab nella slice `spaces`, record in `tabs`.
- `navigationHistory.canGoBack()` ignora la cronologia same-document: indietro/avanti si calcolano da `getAllEntries()`/`getActiveIndex()` e si naviga con `goToIndex`.
- `TabManager.unloadTab` non deve chiamare `ElectronChromeExtensions.removeTab` senza prima marcare la rimozione interna: la libreria richiama `impl.removeTab`, che altrimenti chiude il record. Flag `internalRemovalIds`.
- I popup senza dimensioni diventano tab adottando `options.webContents` in una `WebContentsView` dentro `createWindow` (creare un webContents proprio nel handler blocca il main). L'attivazione del nuovo tab è differita con `setImmediate`.
- `before-input-event` va registrato prima di creare la finestra: `keybindings` è la prima funzionalità in `start`. I test e2e inviano tasti con `webContents.sendInputEvent` (gli eventi CDP di Playwright non passano da `before-input-event`).
- I test e2e usano `NIDO_USER_DATA` (cartella temporanea) e l'hook `globalThis.__nidoE2E` attivo solo con `NIDO_E2E=1`.
- Estensioni verificate dal Chrome Web Store reale: Dark Reader, uBlock Origin Lite, Bitwarden, Vimium; più una non pacchettizzata. Il pulsante del negozio si chiama «Aggiungi a Nido».
- Nome Nido, dominio `nidobrowser.com` verificato libero via DNS/RDAP (non registrato). Repository pubblico, dominio e CI richiedono consenso esplicito dell'utente.
- Copyright: "Nido contributors" in mancanza di un titolare indicato; chiedere all'utente se vuole un nome proprio.
- `Profile.color` usa già nomi di sistema (red…pink), nessuna migrazione da esadecimale necessaria.

## Files

- `package.json`, `electron.vite.config.ts`, `eslint.config.mjs`, `electron-builder.yml`, `tsconfig*.json`, `vitest.config.ts`, `.gitignore`, `LICENSE`, `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `THIRD_PARTY_NOTICES.md` (created)
- `docs/architecture.md`, `docs/keybindings.md` (created)
- `src/app/**`, `src/shared/**`, `src/features/**` (created)
- `scripts/check-licenses.mjs`, `scripts/generate-notices.mjs`, `scripts/vmp-sign.mjs` (created)
- `e2e/**` (created)
- `resources/entitlements.mac.plist` (created)
