# Popup: la scheda destinazione resta visibile e carica

## Change

Una scheda aperta da un link (target=_blank, window.open, Command/Ctrl-click) ora viene mostrata e caricata: `adoptView` aggiunge e nasconde la view prima di agganciare gli hook, poi riapplica bounds/visibilità se la scheda è attiva; il click con modificatore resta in background; l'helper `isPopupFeatures` evita di aprire finestre per `noopener`/`noreferrer`.

## Decisions

- Causa vera del tab bianco: `adoptView` chiamava `attachWebContents` prima di `addChildView`/`setVisible(false)`; `hooks.onTabCreated` → `electron-chrome-extensions.addTab` → `tabs.onActivated` → `selectTab` → `tabs.activate` attivava la nuova scheda durante l'aggancio, poi `adoptView` la nascondeva; `popup.tab-created` nel `setImmediate` veniva assorbito da `emitActive` (stessa `lastEmittedActive`) e nessuno riapplicava `applyActiveTab`. La pagina risultava caricata ma la view invisibile.
- Ordine in `adoptView`: `entry.view = view` → `addChildView` → `setVisible(false)` → `attachWebContents` → se `activeTabId === tabId` ricalcola layout, `setBounds` e `setVisible(true)`. Non riportare l'ordine vecchio.
- `electron-chrome-extensions` attiva ogni tab aggiunto (in `observeTab` chiama `onActivated` → `setActiveTab` → `selectTab`). Per non attivare le schede aperte in background (`disposition === 'background-tab'`), `TabManager` marca il tab in `backgroundAdoptions` solo durante `adoptView`; il `selectTab` di `extensions/runtime.ts` ignora quell'attivazione e in `onTabCreated` registra prima la scheda attiva del profilo, poi la nuova.
- `handleWindowOpen`: `isPopupFeatures` (in `tabs/main/popupFeatures.ts`, puro) decide finestra o scheda; ignora `noopener`, `noreferrer`, `attributionsrc` e usa il valore di `popup`. Con `createWindow` senza guest carica `details.url`; con guest `recoverPopupGuest` carica solo se `getURL() === ''`, `!isLoading()`, http(s) e senza `postBody`, poi riallinea `loading`/`canGoBack`/`canGoForward`.
- `adoptView` chiude il webContents creato in proprio se manca la finestra; se `popupHandler` fallisce/non crea, chiude solo il webContents senza guest e logga un warning.

## Files

- `src/features/tabs/main/manager.ts` (modified)
- `src/features/tabs/main/popupFeatures.ts` (created)
- `src/features/tabs/main/popupFeatures.test.ts` (created)
- `src/features/extensions/main/runtime.ts` (modified)
- `e2e/tests/features.spec.ts` (modified)

## Verification

- `pnpm test` (44 file, 258 test), `tsc` node/web, ESLint sui file toccati, `check-licenses`, `check-tokens` puliti.
- E2E qui (Ubuntu + libgtk-3 in `/tmp/gtklibs`, `ELECTRON_DISABLE_SANDBOX=1`, `xvfb-run`): `features.spec.ts -g "popup:"` 2/2 passati (anchor `_blank` visibile, Command/Ctrl-click in background carica restando inattiva, `noopener` fa una scheda, finestra con size invariata, nessun webContents residuo); `features.spec.ts -g "extensions:"` 4/4 passati. `tabs.spec.ts` 5/9, 4 falliti su favicon/timeout campo indirizzo non legati a questo flusso.
- Sul Mac: `pnpm dev`/build e `Command+click` su un link; `pnpm exec playwright test -c e2e/playwright.config.ts e2e/tests/features.spec.ts -g "popup:"`.

## Commit proposto

- `fix(tabs): show adopted popup views and keep modifier-click tabs in background`
