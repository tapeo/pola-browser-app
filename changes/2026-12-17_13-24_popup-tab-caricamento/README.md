# Schede da link: caricamento e features

## Change

Una scheda aperta da un link (target=_blank, window.open) ora carica sempre: nel ramo `createWindow` senza `guest` il manager carica `details.url` da sé, nel ramo con `guest` adotta la view in modo sincrono e riallinea lo stato runtime; `noopener`/`noreferrer` non aprono più una finestra separata.

## Decisions

- `isPopupFeatures(features)` in `tabs/main/popupFeatures.ts` (puro, testato): token separati da virgola, ignora `noopener`, `noreferrer`, `attributionsrc`; `popup` usa il suo valore booleano; qualsiasi altra feature (width, height…) apre ancora una finestra `BrowserWindow`.
- `handleWindowOpen` → `createWindow`: `popupHandler` in try/catch; se fallisce o torna null chiude il webContents creato in proprio (solo senza guest) e logga un warning; `adoptView` è chiamato subito (listener attivi prima della navigazione) e riceve `closeOnMissingWindow = !guest` per non lasciare webContents orfani.
- Senza `guest` (Cmd/Ctrl-click, click centrale, OpenURLFromTab) `loadURL(details.url, { httpReferrer, postData, extraHeaders })` parte subito dopo l'adozione; le schede in background caricano ma restano inattive (`popup.tab-created` solo se `disposition !== 'background-tab'`).
- Con `guest` `recoverPopupGuest` nel `setImmediate` carica l'URL solo se `getURL() === ''`, `!isLoading()`, URL http(s) e nessun `postBody`; poi riallinea `loading`, `canGoBack`, `canGoForward` e notifica. L'attivazione resta differita con `setImmediate`.
- `spaces/main/index.ts` invariato (`createTab` con `background: true` più attivazione su `popup.tab-created`).

## Files

- `src/features/tabs/main/popupFeatures.ts` (created)
- `src/features/tabs/main/popupFeatures.test.ts` (created)
- `src/features/tabs/main/manager.ts` (modified)
- `e2e/tests/features.spec.ts` (modified)

## Verification

- `pnpm test` (43 file, 257 test), `tsc` node e web, ESLint sui file toccati, `check-licenses`, `check-tokens` puliti.
- E2E non eseguibile su questo server (manca `libgtk-3`): nuovo test `popup: anchor link and modifier click open loading tabs, noopener stays a tab` da eseguire sul Mac.

## Commit proposto

- `fix(tabs): load popups without guest and treat noopener features as tabs`
