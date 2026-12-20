## Change

Le azioni delle estensioni non sono più una fila di icone nella nav-row: un unico tasto Extensions nello stesso stile degli altri apre un menu a pop-over con icona, nome e badge di ogni estensione attiva nella tab e nel profilo correnti.

## Decisions

- `ExtensionsMenu` sostituisce `BrowserActions` in `Sidebar`; il tasto usa `IconButton` con l'icona `extensions` (`Puzzle`), `aria-haspopup="menu"`, `aria-expanded` e `aria-controls`; è disabilitato senza `activeWebContentsId` e sparisce senza profilo o con zero azioni.
- Il menu legge lo stato dal bridge `window.browserAction` della libreria tramite `actionsStore`: un solo listener `update`, un solo observer per partizione, guardia sulla partizione corrente e caricamento iniziale con `getState`.
- Clic su una voce: menu chiuso e `browserAction.activate` con `eventType: 'click'`, `alignment: 'bottom right'` e `anchorRect` del tasto; tasto destro: `contextmenu` con `anchorRect` della riga.
- Precedenza dei valori per tab su quelli globali, badge nascosto se il testo è vuoto, colori del badge inline perché dati dell'estensione, fallback `--accent`; ordinamento alfabetico per nome visualizzato (`name` dell'estensione, poi `title`, poi id).
- Popover `position: fixed`, allineato a destra del tasto con larghezza massima misurata per restare nella sidebar, `overflow-y: auto`; chiusura su mousedown esterno, `Escape` (focus al tasto), `Tab`, blur della finestra, cambio profilo o lista vuota; frecce, Home/End e roving `tabIndex`.
- La CSP della sidebar consente `crx:` in `img-src` per le icone delle azioni.

## Files

- `src/features/extensions/renderer/BrowserActions.tsx` (deleted)
- `src/features/extensions/renderer/ExtensionsMenu.tsx` (created)
- `src/features/extensions/renderer/actionsStore.ts` (created)
- `src/features/extensions/renderer/actionsStore.test.ts` (created)
- `src/features/extensions/renderer/index.ts` (modified)
- `src/shared/renderer/global.d.ts` (modified)
- `src/shared/renderer/ui/Icon.tsx` (modified)
- `src/shared/renderer/ui/components.tsx` (modified)
- `src/app/renderer/sidebar/Sidebar.tsx` (modified)
- `src/app/renderer/sidebar/sidebar.css` (modified)
- `src/app/renderer/sidebar/index.html` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build`.
- `pnpm e2e` e la prova manuale con estensioni reali non eseguiti in questo ambiente Linux; da fare sul client Mac.
