## Change

La navigazione privata non è più uno spazio effimero ma uno stato per scheda dentro gli spazi normali: una scheda regolare si converte in privata e torna al profilo di origine, le schede pinnate/essenziali aprono una copia privata, e la sessione in memoria resta condivisa e distrutta quando non restano schede private. Così la privata convive con spazi, cartelle e riordino senza un contenitore speciale.

## Decisions

- `Space.private` rimosso da tipi e schema; `Placement.private?: boolean` marca la collocazione privata. `projectSpacesForPersistence` scarta i placement `private` e azzera in `activeTabIdBySpace` i riferimenti a tab proiettati via; `movePlacement` conserva il flag `private`.
- `TabRecord.returnProfileId?: string` ricorda il profilo persistente da cui la scheda è stata resa privata; `tabs.setPrivate { tabId, private }` (schema accetta anche stringhe `'true'`/`'false'`) converte la scheda regolare distruggendo la view, azzerando `history`, aggiornando il placement e riaprendola in `private` o in `returnProfileId` (fallback: profilo di default dello spazio). Alla conversione inversa azzera `pinnedUrl`/`pinnedFavicon` e termina la sessione se non restano schede private.
- `tabs.openInPrivateTab { tabId }` per pinnate/essenziali: apre una copia regolare privata accanto all'originale, nello spazio della placement (o spazio attivo per le essenziali).
- `private.closeSession` chiude tutte le schede con profilo `private`, pulisce `recentTabIds` ed `endPrivateSession()`; nessuna gestione di spazio privato. `private.newTab` apre il New tab panel in modalità nuova con switch privata (`view.newTab.private`), o inverte lo switch se il pannello è già aperto in modalità nuova senza cambiare `requestId` né il testo digitato; `navigation.setNewTabPrivate { private }` guida lo switch.
- `navigation` non importa più `spaces`: rimosse `activatePrivateSpace`/`isActiveSpacePrivate`; `private.openUrl` crea la scheda privata nello spazio attivo.
- Scheda privata: niente pin/essential/folder/profile switch/unload/drag tra spazi con kind non regular; può essere riordinata e spostata tra spazi come regolare (il flag `private` segue). `stopSpacesFeature`/`loadedSpaceTabIds` escludono le schede private dall'unload. Menu contestuale scheda: checkbox `Private tab` per le regolari, `Open in a private tab` per pinnate/essenziali, `Close all private tabs` con almeno due schede private.
- `TabManager` propaga il `profileId` della scheda sorgente a `openUrlHandler` per i link aperti dai menu contestuali (eredità privata); popup e `window.open` ereditano già il profilo dalla partizione.
- UI: rimossi banner privato in sidebar e stile/badge dello spazio privato; restano badge maschera sulle schede private, chip `Private` in UrlBar e New tab panel, switch privata del pannello, bordo/placeholder privato. `NewTabPanel` in modifica deriva lo stato privato dalla scheda attiva.
- E2E `private-browsing.spec.ts` riscritta per il modello per-scheda: switch del pannello, conversione bidirezionale con cookie isolati e popup privata.

## Files

- `README.md`, `docs/architecture.md` (modified)
- `src/shared/common/{types,profiles,profiles.test}.ts` (modified)
- `src/features/spaces/main/{index,state,state.test,tabContextMenu,tabContextMenu.test}.ts` (modified)
- `src/features/spaces/renderer/{SpaceTree,SpacesFooter}.tsx` (modified)
- `src/features/navigation/main/index.ts` (modified)
- `src/features/tabs/main/{manager,state}.ts` (modified)
- `src/app/renderer/sidebar/Sidebar.tsx` (modified)
- `e2e/tests/private-browsing.spec.ts` (modified)
