## Change

I test e2e ora nascondono le finestre dell'app e non rubano il focus: l'app entra in modalità background solo con `NIDO_E2E=1` e `NIDO_E2E_WINDOWS=background`, impostata di default da `launchApp`.

## Decisions

- `src/shared/main/background-windows.ts` centralizza `isBackgroundWindows`, `backgroundWindowOptions` (show false, opacity 0, hasShadow false, skipTaskbar, fullscreenable false) e `presentWindow` (showInactive + setIgnoreMouseEvents true in background, show + focus in visible).
- In background `app.dock.hide()`, `setHtmlFullScreen` non chiama `setFullScreen`, i popup creati da Chromium vengono presentati su `did-create-window`.
- `NIDO_E2E_HEADED=1` o `PWDEBUG` rendono le finestre visibili; `launchApp({ windows: 'visible' })` vale per un singolo test; `screenshots.mjs` resta visibile perché non imposta `NIDO_E2E_WINDOWS`.
- `focus:` e `video: Picture-in-Picture` hanno il tag `@window` ed sono esclusi da `pnpm e2e` tramite `grepInvert`; `pnpm e2e:headed` li esegue. Il test focus non può passare in background: `webContents.getFocusedWebContents()` vale null finché su macOS la finestra non è key, e renderla key richiede attivare l'app.
- I test in background usano gli stessi flag Chromium dell'harness (`--disable-renderer-backgrounding`, `--disable-background-timer-throttling`, `--disable-backgrounding-occluded-windows`).

## Files

- `src/shared/main/background-windows.ts` (created)
- `src/app/main/index.ts` (modified)
- `src/features/shell/main/index.ts` (modified)
- `src/features/tabs/main/manager.ts` (modified)
- `src/features/downloads/main/prompt.ts` (modified)
- `e2e/harness/app.ts` (modified)
- `e2e/playwright.config.ts` (modified)
- `e2e/tests/features.spec.ts` (modified)
- `package.json` (modified)
- `README.md` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (46 passed), `pnpm build` sul Mac.
- `pnpm e2e`: 26 passed; app in primo piano invariata durante la corsa; `/tmp/nido-smoke.png` 2640x1720 non vuoto (mean 0.32, std 0.18).
- `pnpm e2e:headed`: 28 passed.
- Lampeggio dell'icona nel Dock non verificato a vista.
