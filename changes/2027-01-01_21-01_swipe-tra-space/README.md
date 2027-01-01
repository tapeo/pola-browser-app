## Change

Swipe orizzontale con due dita sulla sidebar per passare allo Space successivo o precedente, con la lista delle tab che segue le dita e si assesta sullo Space vicino al rilascio.

## Decisions

- Logica pura in `src/features/spaces/shared/spaceSwipe.ts` con test: asse a 8 px e rapporto 1.35, fine gesto dopo 120 ms di silenzio o a una pagina intera, elastico ai bordi, rilascio oltre metà pagina o con lancio negli ultimi 150 ms, modalità a scatto per riduci movimento e rotelle a scatto (un solo Space per gesto), inerzia scartata fino a pausa, cambio direzione o `deltaX` che torna a crescere.
- `SpacePager` (`src/features/spaces/renderer/SpacePager.tsx`) ascolta `wheel` non passivo sulla sidebar (tutta l'area), non sulla lista: a riposo è montato solo lo Space attivo, il vicino si aggiunge durante il gesto come `inert` e senza eventi `folder-new`/`folder-rename`, e diventa attivo senza rimontare il DOM.
- Trasformazioni scritte direttamente sugli elementi `.space-pane` (nessun render React per evento); al rilascio Web Animations a `--duration-medium` insieme a `spaces.activate`; il pager aspetta lo Space richiesto ignorando gli stati intermedi, è interrompibile da un nuovo gesto dopo che la vista è cambiata e rientra se il comando fallisce. `settleToRest` riporta indietro un trascinamento non confermato; `scrollMemory` ricorda lo scorrimento verticale per Space.
- L'animazione d'ingresso di `SpaceTree` resta per clic e ⌃1…9 tramite la prop `enter`, e viene saltata dopo uno swipe perché il pannello vicino è già montato; `SpaceTree` riceve `spaceId`, `activeTabId` e `interactive` e costruisce la vista derivata.
- CSS: `.sidebar-scroll` deve restare genitore diretto di `[data-part='tab-list']` perché il tema Glass ci aggancia i margini negativi con `:has(> [data-part='tab-list'])`; `.space-pager` ritaglia solo in orizzontale (`overflow-x: clip`) e porta i vecchi margini orizzontali negativi, `.space-pane > .sidebar-scroll` è assoluto con margini orizzontali zero, la regola essentials diventa `.essentials + .space-pager .sidebar-scroll`. Non inserire altri wrapper tra `.sidebar-scroll` e `[data-part='tab-list']`.
- Il gesto è ignorato con un solo Space, durante trascinamenti, con un campo di rinomina/new folder focalizzato, con menu/popover aperti e con Ctrl (zoom); se Essentials o la riga degli Space hanno overflow orizzontale il gesto resta a loro.
- Non modificati clic e ⌃1…9 (nessuno scorrimento del pager).

## Files

- `src/features/spaces/shared/spaceSwipe.ts` (created)
- `src/features/spaces/shared/spaceSwipe.test.ts` (created)
- `src/features/spaces/renderer/SpacePager.tsx` (created)
- `src/features/spaces/renderer/SpaceScroll.tsx` (created)
- `src/features/spaces/renderer/SpaceTree.tsx` (modified)
- `src/features/spaces/renderer/index.ts` (modified)
- `src/app/renderer/sidebar/Sidebar.tsx` (modified)
- `src/app/renderer/sidebar/sidebar.css` (modified)
- `e2e/tests/space-swipe.spec.ts` (created)
- `docs/features.md`, `docs/architecture.md` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `npx vitest run src/features/spaces` (127 test, 14 file).
- `pnpm build` e `npx playwright test -c e2e/playwright.config.ts space-swipe` (9 test); regressioni: essentials, sidebar-right, sidebar-touches, themes, tabs, features -g space.
