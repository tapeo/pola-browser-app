## Change

Con la sidebar nascosta, il puntatore fermo sul bordo della finestra dal lato della sidebar la fa comparire e richiudere da sola; ⌃⌘S la fissa.

## Decisions

- Push, non overlay: il renderer della sidebar è il webContents principale, che sta sopra i child view; una sidebar sovrapposta richiederebbe una seconda copia del renderer (barra indirizzi, drag and drop, focus, chooser passkey, comandi). Riusando l'hold `setSidebarHold` tornano da soli semafori, area di trascinamento e resizer. La pagina si ridimensiona all'apertura e alla chiusura, come con ⌃⌘S.
- Strip trasparente `WebContentsView` (`app/renderer/sidebaredge`) come il resizer del pannello, creato da `shell` solo con sidebar nascosta, non in HTML fullscreen, senza `sidebarVisible` e senza altri hold. Larghezza 6 px, altezza piena.
- Costanti in `src/shared/common/constants.ts`: `SIDEBAR_PEEK_EDGE_WIDTH` 6, `SIDEBAR_PEEK_DWELL_MS` 150, `SIDEBAR_PEEK_CLOSE_DELAY_MS` 400, `SIDEBAR_PEEK_TOLERANCE` 8. Poll locale di 100 ms solo mentre la peek è attiva.
- Comando `shell.peekSidebar` (titolo `Peek sidebar`, categoria `Pola`, schema `z.object({})`, nessun tasto): non esegue nulla se non è il caso o se già attiva; imposta l'hold `peek` e non sposta il focus. Lo strip lo invoca dopo 150 ms di dwell o al pointer down.
- Chiusura: `shouldEndPeek` resetta il timer se il puntatore è nella zona (larghezza sidebar + divider + tolleranza, lato specchiato per i temi con sidebar a destra) o se la sidebar ha il focus; altrimenti chiude dopo 400 ms fuori. Chiamato anche su blur finestra, HTML fullscreen, sidebar fissata e chiusura finestra.
- `sidebarPeek: boolean` in ViewState; il pulsante nella sidebar diventa `Keep sidebar open (⌃⌘S)` con icona `panelLeftOpen`/`panelRightOpen` quando `sidebarPeek` è vero.
- Fissaggio: ⌃⌘S, menu View e pulsante chiamano `shell.toggleSidebar`, che imposta `sidebarVisible` a true e termina la peek.
- Sostituisce la riga "Niente reveal al passaggio del mouse" in `2026-12-17_23-05_nascondi-sidebar`, che resta invariata.
- Nessuna impostazione per disattivare la peek: con la sidebar nascosta vale sempre.

## Files

- `src/shared/common/constants.ts` (modified)
- `src/shared/common/types.ts` (modified)
- `src/shared/common/icons.ts` (modified)
- `src/shared/renderer/ui/Icon.tsx` (modified)
- `src/features/shell/main/index.ts` (modified)
- `src/features/shell/main/sidebarPeek.ts` (created)
- `src/features/shell/main/sidebarPeekBounds.ts` (created)
- `src/features/shell/main/sidebarPeekBounds.test.ts` (created)
- `src/app/renderer/sidebar/Sidebar.tsx` (modified)
- `src/app/renderer/sidebaredge/index.html` (created)
- `src/app/renderer/sidebaredge/main.tsx` (created)
- `src/app/renderer/sidebaredge/SidebarEdge.tsx` (created)
- `src/app/renderer/sidebaredge/sidebaredge.css` (created)
- `electron.vite.config.ts` (modified)
- `docs/keybindings.md` (modified)
- `docs/architecture.md` (modified)
- `e2e/tests/features.spec.ts` (modified)

## Verification

- `pnpm typecheck`, `pnpm test` (84 file, 516 test), `pnpm lint` e `pnpm build` sul client: tutti verdi.
- E2E `features.spec.ts -g "sidebar:"` sul client (2 test: nascondi/mostra e peek dal bordo): passato.
- La chiusura automatica con il puntatore reale è coperta dai test unitari di `shouldEndPeek` e `isInPeekZone`; non verificata a mano.
