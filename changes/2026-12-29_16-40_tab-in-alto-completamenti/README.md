## Change

Completa i tab in alto: pannello per cartelle e `+N`, menu contestuali funzionanti, campo rinomina in barra, etichetta licenza/aggiornamenti, stati dei tab, menu nativo delle estensioni e bagliore sulla pagina vuota.

## Decisions

- Cartelle e `+N` aprono un pannello in una `WebContentsView` separata (`app/renderer/tabspanel`, `data-window="tabspanel"`), trasparente da sotto la prima riga al fondo, ancorato al rettangolo del pulsante passato in `{ anchor }`; si chiude con seconda pressione, Esc, clic fuori, resize, blur ritardato (sospeso mentre è aperto un menu nativo tramite callback di `popup`), eliminazione cartella e cambio spazio. `spaces.folderMenu` e `tabs.listMenu` ora aprono/chiudono il pannello e `spaces.closeTabPanel` lo chiude.
- Rinomina e nuova cartella: campo di testo nella barra per spazi e cartelle di primo livello, nel pannello per le sottocartelle; il menu dello spazio e il suo menu contestuale hanno Nuovo spazio e Nuova cartella.
- Etichetta compatta licenza/aggiornamenti tra indirizzo ed estensioni (solo icona sotto `max-width: 1000px`), la licenza vince sull'aggiornamento; menu estensioni nativo con icone dal manifest e voci opzioni.
- Stati: linea colorata del profilo sui tab normali e sui fissati, pallino unread e icona audio/mute sui fissati, tab attenuati per pannello/altra finestra.
- Bagliore all'avvio: con i tab in alto solo sulla pagina vuota e con tinta d'accento; la sidebar resta com'è.
- Aggiunta la finestra tema `tabspanel` a `WINDOW_NAMES` e aggiornato il documento generato `docs/design.md`.

## Files

- `src/shared/common/constants.ts`, `src/shared/common/types.ts`, `src/shared/common/i18n/catalog-common.ts`, `electron.vite.config.ts`, `src/features/themes/main/tokens.ts` (modified)
- `src/features/spaces/main/index.ts`, `src/features/spaces/main/tabSpanel.ts` (created), `src/features/spaces/renderer/SpaceSwitcher.tsx`, `FolderChip.tsx`, `StripTab.tsx`, `TabStrip.tsx`, `index.ts` (modified)
- `src/features/extensions/main/registry.ts`, `src/features/extensions/main/index.ts`, `src/features/extensions/renderer/TopExtensionsMenu.tsx` (created), `index.ts` (modified)
- `src/app/renderer/sidebar/TopBar.tsx`, `TopNotices.tsx` (created), `topbar.css`, `Sidebar.tsx`, `useLaunchGlow.ts` (modified)
- `src/app/renderer/tabspanel/index.html`, `main.tsx`, `TabPanelPage.tsx`, `tabspanel.css` (created)
- `src/features/shell/main/index.ts` (modified)
- `e2e/tests/onboarding.spec.ts` (modified), `e2e/tests/top-tabs-panel.spec.ts` (created)
- `docs/features.md`, `docs/architecture.md`, `docs/themes.md`, `docs/design.md` (modified)

## Verification

- `pnpm typecheck`, `pnpm build` passed; `pnpm exec playwright test -c e2e/playwright.config.ts tests/onboarding.spec.ts tests/top-tabs-panel.spec.ts` passed (12 test).
- `pnpm lint` passed. Unit tests: `no-raw-px.test.ts` fallisce per `0px` in `sidebar.css` di un'altra modifica in corso, non per questi file.
