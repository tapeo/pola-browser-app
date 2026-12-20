## Change

Gli essenziali passano da una griglia di sole favicon dentro la lista a una barra fissa sotto il campo indirizzo, con tile larghe 1–4 colonne, trascinamento bidirezionale tra griglia e sidebar, badge di audio e profilo, e menu contestuale completo (Reset/Use current page as pinned URL, Pin to space, Remove from essentials, Mute, PiP, Unload, Close).

## Decisions

- Modello: resta il `Placement` di `state.ts`; essenziali globali (`spaceId: null`), attivo per space in `activeTabIdBySpace`, unload/reset a `pinnedUrl` invariati. ⌘1–⌘9 resta sui tab (`tabs.activate1….9`), quindi l'accesso numerico agli essenziali non è stato aggiunto.
- `EssentialsGrid` sta fuori da `.sidebar-scroll` (Sidebar.tsx), con `flex-shrink: 0`; le colonne sono calcolate da `essentialColumnCount(width, gap, tabCount)` in `essentialsLayout.ts` (min(essenziali, 4, floor((larghezza+gap)/(48+gap)))), lette da un ResizeObserver e passate in `--essential-cols`.
- Tile: `<div role="button">` con `data-testid="essential-tile"` e `data-tab-id`, tabindex mobile, frecce/Invio/Spazio; cursore di inserimento 2px `--accent` sui lati prima/dopo in base all'asse X; area di rilascio `essentials-dropzone` solo senza essenziali e durante un trascinamento di tab.
- Drag: `useDraggingTab()` in `drag.ts` osserva lo stato; dalla griglia si accetta qualunque kind (lo spostamento lo fa `tabs.moveTab`); `nextEssentialAfter` salta il tab trascinato per non spostarlo in fondo quando si rilascia subito dopo il precedente.
- Spostamento griglia → pinned/regular: gestito da SpaceTree/pinnedDrop già esistenti, incluso `beforeFolderId`; griglia → regular usa `.regular-list`.
- Badge condivisi in `TabBadges.tsx` (`TabProfileDot`, `TabAudioBadge`, `tabProfile`); su tile: pallino profilo in basso a destra se diverso dal default della space attiva, cerchio audio 14px in alto a destra che chiama `media.muteToggle` senza attivare il tab.
- Menu contestuale essenziali: Reset (abilitato solo se `url !== pinnedUrl`), Use current page as pinned URL (`tabs.setPinnedUrl`, vale anche per pinned), Pin to space (`tabs.pinToSpace`, pinned nella space attiva), Remove from essentials, Change profile, Mute/Unmute se `runtime.audible || muted` (letto dallo slice `media`), PiP, Unload (disabilitato se scarico), Close. Stesso `setPinnedUrl` e mute disponibili per pinned.
- Niente colori hex; solo token CSS. `prefers-reduced-motion` disattiva il `scale(.96)`.

## Files

- `src/app/renderer/sidebar/Sidebar.tsx` (modified)
- `src/app/renderer/sidebar/sidebar.css` (modified)
- `src/features/spaces/renderer/EssentialsGrid.tsx` (modified)
- `src/features/spaces/renderer/TabBadges.tsx` (created)
- `src/features/spaces/renderer/TabRow.tsx` (modified)
- `src/features/spaces/renderer/drag.ts` (modified)
- `src/features/spaces/renderer/essentialsLayout.ts` (created)
- `src/features/spaces/renderer/essentialsLayout.test.ts` (created)
- `src/features/spaces/main/index.ts` (modified)
- `e2e/tests/essentials.spec.ts` (created)
- `README.md` (modified)

## Verification

- Sul client (copia sincronizzata), con `PATH` che include `/opt/homebrew/bin`:
  - `npm run lint`: i file toccati sono puliti (ESLint, check-tokens, check-licenses); resta un errore preesistente in `src/features/suggestions/main/index.ts` (`ctxRef` inutilizzato).
  - `tsc -p tsconfig.web.json --noEmit` e `tsconfig.node.json`: nessun errore nei file toccati; restano errori in `src/features/suggestions/**` e `Settings.suggestionsEnabled` in `shell/main`.
  - `npm run build` ok; `vitest run src/features/spaces/renderer/essentialsLayout.test.ts src/features/spaces/main/state.test.ts` (16 passed).
  - `npm run e2e -- e2e/tests/essentials.spec.ts` (3 passed), `e2e/tests/tabs.spec.ts` (tutti verdi); `features.spec.ts` ha 3 fallimenti in test di ordine cartelle/root order (`[0,1]` vs `[0,2]`, drop di un tab tra cartelle) estranei a questa modifica.
