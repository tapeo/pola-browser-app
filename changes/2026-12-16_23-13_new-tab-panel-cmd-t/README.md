## Change

⌘T non usa più il campo indirizzo della sidebar in modalità "nuovo tab": apre un pannello **New tab** sopra l'area della pagina, separato dal campo indirizzo che ora modifica solo il tab corrente. Il pannello contiene il campo indirizzo e il chip del profilo ("Open in"); Invio apre il tab, Esc, un clic fuori o di nuovo ⌘T lo chiudono senza creare nulla. Quando la space non ha tab attivi il pannello si apre da solo.

## Decisions

- **Vista dedicata**: nuovo renderer `src/app/renderer/newtab` (pagina HTML, `NewTabPage` con `useNidoView` + `useThemeStyles`, componente `NewTabPanel` in `src/features/navigation/renderer/`), caricato in un `WebContentsView` trasparente (`setBackgroundColor('#00000000')`, preload `shell`) aggiunto a `window.contentView` da `navigation` e posizionato da `newTabPanelBounds` (`src/features/navigation/main/panelBounds.ts`) nel rettangolo del tab. Visibile solo quando `ViewState.newTab.open` è vero e non in HTML full screen.
- **Stato e comandi**: `ViewState.newTab = { open }` (runtime, in memoria). `tabs.new` (⌘T) apre il pannello o lo chiude se già aperto; `navigation.focusUrl` (⌘L) apre il campo della sidebar sul tab attivo, oppure il pannello se non c'è un tab attivo; `navigation.closeNewTab` (schema `z.object({})`, non assegnabile) chiude il pannello e restituisce il focus alla pagina (o alla sidebar se non c'è un tab). `active-tab-changed` con `tabId: null` apre il pannello, con un tab lo chiude senza riassegnare il focus (lo fa già `TabManager`).
- **Focus e clic fuori**: `contents.on('focus')` su ogni webContents creato (registrato in `registerNavigation`, prima delle finestre): se un contenuto diverso dal pannello prende il focus mentre il pannello è aperto, il pannello si chiude; il menu del profilo mette in pausa questo controllo finché è aperto.
- **Eventi verso le viste ausiliarie**: `shell.registerRendererContents` registra la vista del pannello; `app/main` invia `nido:view` e `nido:ui` anche a quelle viste e include i loro webContents nello scope "browser" delle shortcut, così ⌘T/⌘L/Esc funzionano con il pannello a fuoco. `UiEvent` `new-tab-focus` per focalizzare il campo del pannello.
- **Campo della sidebar solo "modifica tab corrente"**: `UrlBar` ha un solo stato di editing (niente più `mode: 'new'` né profilo del nuovo tab); clic o ⌘L modificano l'URL del tab attivo, Invio naviga con `navigation.navigate`. Senza tab attivo: placeholder `Press ⌘T to open a tab`, chip profilo nascosto, un clic o ⌘L aprono il pannello.
- **Chip profilo**: nella sidebar mostra il profilo del tab corrente, tooltip/aria-label `Reopen this tab in another profile`, e il menu nativo ha l'intestazione `Reopen this tab in…`. Nel pannello il chip mostra `Open in` e apre lo stesso menu in modalità `new`.
- **Test**: aggiornati i test e2e che creavano il primo tab dal campo indirizzo (ora usano `tabs.create`, il pannello o il nuovo harness `submitNewTabPanel`/`pressEscapeInNewTabPanel`); aggiunto `e2e/tests/newtab.spec.ts` per toggle con ⌘T, Invio che crea il tab, space vuota che apre il pannello ed Esc che non crea nulla; aggiornati i test focus e shortcut. Test unitario per `newTabPanelBounds`.

## Files

- `src/shared/common/types.ts` (modified)
- `src/features/shell/main/index.ts` (modified)
- `src/features/navigation/main/index.ts` (modified)
- `src/features/navigation/main/panelBounds.ts`, `panelBounds.test.ts` (created)
- `src/features/navigation/renderer/NewTabPanel.tsx` (created)
- `src/features/navigation/renderer/UrlBar.tsx` (modified)
- `src/features/navigation/renderer/index.ts` (modified)
- `src/app/renderer/newtab/index.html`, `main.tsx`, `NewTabPage.tsx`, `newtab.css` (created)
- `src/app/main/index.ts` (modified)
- `electron.vite.config.ts` (modified)
- `e2e/harness/app.ts` (modified)
- `e2e/tests/newtab.spec.ts` (created)
- `e2e/tests/tabs.spec.ts`, `e2e/tests/features.spec.ts` (modified)
- `docs/architecture.md`, `docs/keybindings.md`, `README.md` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (132 passed), `pnpm build`: passed in this environment (Linux).
- `pnpm e2e`: non eseguito qui (Electron non si avvia in questo ambiente); i test e2e sono aggiornati ma vanno eseguiti sul Mac. Non verificati a vista: resa del pannello trasparente, ombra e focus tra pannello, pagina e sidebar.
