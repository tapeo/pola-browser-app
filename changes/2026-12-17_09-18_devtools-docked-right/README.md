## Change

L'inspector (⌥⌘I, `tabs.devtools` e "Inspect element" nel menu contestuale) ora si apre ancorato a destra della pagina, dentro l'area del tab, invece che in una finestra separata. Richiesta dell'utente: «Il problema è che apre l'inspector in una finestra e non a destra, di fianco al browser.»

## Decisions

- Si usa il dock nativo di Electron: `webContents.openDevTools({ mode: 'right' })` sul webContents del tab (`WebContentsView`). Niente vista DevTools separata né nuova regione di layout: il dock vive dentro il rettangolo `layout.tab`, quindi sidebar, side panel, find bar e resize restano invariati.
- `src/features/tabs/main/devtools.ts` centralizza `toggleDevTools` (chiude e rifocalizza la pagina se aperto, altrimenti apre a destra con `activate: true`) e `ensureDevToolsDocked` (apre a destra con `activate: false` se chiuso).
- Nessun fallback detach scritto a mano: Electron lo applica da sé quando il webContents non ha una finestra proprietaria.
- "Inspect element" chiama `ensureDevToolsDocked` prima di `inspectElement`, così non riapre nel vecchio stato docked/detached.
- Il tab ancorato nel side panel resta fuori scope: il target è il tab attivo principale (`getActiveWebContents()`).
- Gate da verificare sul Mac: con castlabs v45 il dock nativo su `WebContentsView` va provato con side panel aperto/chiuso, sidebar nascosta, find bar, resize, cambio tab e chiusura tab; se fallisce serve il piano B (DevTools in una `WebContentsView` dedicata e split del layout).

## Files

- `src/features/tabs/main/devtools.ts` (created)
- `src/features/tabs/main/devtools.test.ts` (created)
- `src/features/tabs/main/index.ts` (modified)
- `src/features/tabs/main/manager.ts` (modified)
- `docs/keybindings.md` (modified)
