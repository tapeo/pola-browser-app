## Change

Le righe scheda del New tab panel (lista Sidebar e suggerimenti di schede) ora sono trascinabili verso l'area principale o il pannello laterale come quelle della sidebar, per aprire la scheda o crearla in Split View.

## Decisions

- `SuggestionList` accetta prop opzionali `onTabDragPrepare`, `onTabDragStart`, `onTabDragEnd`, `draggingTabId`; solo le righe `kind: 'tab'` diventano `draggable`, con `data-tab-id` e senza `preventDefault` sul `mousedown` (altrimenti il drag nativo non parte).
- `NewTabPanel` usa i helper pubblici di `spaces/renderer` (`prepareTabDrag`, `setDraggingTab`, `useDraggingTab`, `clearDraggingTabLocal`), ammessi dal grafo (`navigation` puo' importare `spaces`); `spaces.tabDragStart` funziona con un'origine diversa dalla sidebar perche' il renderer `tabdrop` viene comunque alzato sopra il New tab panel.
- `spaces.tabDragDrop` emette l'evento di dominio `tab.dropped` (`{ tabId, target }`) dopo un drop riuscito; `navigation` lo ascolta e chiude il New tab panel con `closeNewTabPanel(false)` senza rubare il focus.
- Se il drag viene annullato, `NewTabPanel` riporta il focus sull'input con un timer di 120 ms solo se il pannello e' ancora aperto (`newTabOpenRef`), evitando di rubare il focus dopo un drop.
- Ripristinare il focus dell'input dopo un drop e' evitato dal controllo su `view.newTab.open`; `tab.dropped` chiude il pannello anche per i drag iniziati dalla sidebar mentre il New tab panel e' aperto.

## Files

- `src/features/suggestions/renderer/SuggestionList.tsx` (modified)
- `src/features/suggestions/renderer/suggestions.css` (modified)
- `src/features/spaces/renderer/index.ts` (modified)
- `src/features/spaces/main/tabDrop.ts` (modified)
- `src/features/navigation/renderer/NewTabPanel.tsx` (modified)
- `src/features/navigation/main/index.ts` (modified)
- `e2e/tests/tab-drop.spec.ts` (modified)
- `docs/architecture.md` (modified)
- `README.md` (modified)

## Verification

- Sul client macOS: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, `tab-drop.spec.ts` (2 passed in background, caso `@window` con `POLA_E2E_HEADED=1` passato) e prova nativa con `sendInputEvent` dalla riga del New tab panel (`dragstart` started=true).
