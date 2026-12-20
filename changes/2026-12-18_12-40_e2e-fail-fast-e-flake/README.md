## Change

`release:build` si ferma al primo test e2e fallito invece di proseguire con il resto della suite e della build; ripristinati gli e2e che fallivano o erano instabili (corsa del focus che chiudeva il pannello New Tab, selezione dell'URL in modifica indirizzo, barra del bordo sidebar, attese fragili).

## Decisions

- `e2e/playwright.config.ts` imposta `maxFailures: 1`: Playwright esce al primo test fallito, quindi `run('pnpm e2e')` in `scripts/release.mjs` interrompe subito la build.
- `launchApp` in `e2e/harness/app.ts` non usa più `firstWindow()` (può restituire la view `sidebaredge` o `newtab`): aspetta la page con `/sidebar/index.html`.
- Il pannello New Tab ignora i `focus` dal contenuto della finestra principale (`isMainContent`) e dalle tab ancora in caricamento (`runtime.loading`), così un click sul campo indirizzo o il commit di una pagina non lo chiudono per errore.
- In edit mode `NewTabPanel` seleziona l'URL solo dopo che il valore è stato applicato al DOM (retry su `requestAnimationFrame`), evitando che il set di React sposti il caret a fine input; `new-tab-focus` non richiama `focus()` se l'input è già attivo.
- `startShell` ricalcola il layout dopo `presentWindow`: la finestra può essere ridimensionata dal window manager alla prima visualizzazione e la view del bordo sidebar resterebbe con l'altezza vecchia.
- Il test MV3 `browser namespace` è saltato su Linux (`Electron` non applica i preload ai service worker in questo ambiente); su macOS resta attivo.
- Gli helper onboarding tollerano l'errore di frame disposed quando un click o Escape chiude la finestra welcome; il test di animazione sidebar aspetta l'attributo `data-sidebar-animating` invece di 60 ms fissi.

## Files

- `e2e/playwright.config.ts` (modified)
- `e2e/harness/app.ts` (modified)
- `e2e/tests/features.spec.ts` (modified)
- `e2e/tests/onboarding.spec.ts` (modified)
- `src/features/navigation/main/index.ts` (modified)
- `src/features/navigation/renderer/NewTabPanel.tsx` (modified)
- `src/features/shell/main/index.ts` (modified)
- `docs/release.md` (modified)
- `changes/2026-12-18_12-40_e2e-fail-fast-e-flake/README.md` (created)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (93 file, 599 test), `pnpm build`.
- `pnpm e2e` in Xvfb con `LD_LIBRARY_PATH` locale: 65 passati, 1 saltato (MV3 su Linux), 0 falliti.
- `pnpm exec playwright test -c e2e/playwright.config.ts -g "sidebar: hide and show" --repeat-each=8`, edit address `--repeat-each=12`, e onboarding `--repeat-each=3` senza fallimenti.
