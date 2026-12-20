## Change

I suggerimenti dell'address field (sidebar e pannello New tab) includono ora anche i tab salvati negli space del profilo corrente, oltre a visite e query: un terzo tipo di riga `tab` che, con Invio o clic, passa al tab esistente (`tabs.activate`) invece di aprire un duplicato. La lista resta piatta, massimo sei righe, con lo stesso stile minimale e un'etichetta sobria che indica lo space per i tab di altri space.

## Decisions

- **Perimetro**: tutti i tab con record in `tabs` e un placement in `spaces` (`essential`, `pinned` anche in cartelle chiuse, `regular`), caricati o scaricati, di tutti gli space ma filtrati per profilo (`record.profileId === profileId`); escluso il tab attivo (`activeTabId`). Bonus di punteggio per space attivo ed `essential`. Deduplica per `(url normalizzato, essential|spaceId)` con priorità `essential > pinned > regular`, poi caricato, poi `lastActiveAt`; la visita con lo stesso URL viene soppressa a favore del tab (con promozione `max(tabScore, visitScore * 1.15)`).
- **Dati**: nessuna modifica a `suggestions.json`; i tab sono letti a runtime tramite un provider iniettato da `app/main/index.ts` (`setTabCandidatesProvider`, stesso pattern di `setTabPictureInPictureResolver`) che costruisce lo snapshot da `getSpacesSlice()`, `getTabsSlice()`, `getTabManager()` e `getActiveTabId()`; il grafo delle dipendenze non cambia.
- **Matching**: stesso `normalizeText`/`tokenBoost` di visite e query; per i tab `pinned`/`essential` si cercano corrispondenze anche su `pinnedUrl` (se diverso da `url`) senza resettare lo stato del tab; titolo e favicon mancanti arricchiti da `visits` e `faviconsByOrigin`; URL con parametri sensibili ridotti a `origin + pathname`; URL non `http`/`https` ignorati. Punteggio specifico con `kindWeight` (`essential 2.8`, `pinned 2.4`, `regular 2.0`), moltiplicatore space attivo `1.2`, caricato `1.1` e pavimento di decadimento (`0.4` per essential/pinned, `0.15` per regular).
- **Selezione**: input simile a URL -> merge di tab e visite ordinato, poi query per gli slot liberi; input testuale -> quote morbide 2 tab + 2 visite + 2 query, con riempimento dagli avanzi ordinati per punteggio; tie-breaking per punteggio, tipo (`tab` > `visit` > `query`, con `essential > pinned > regular`), `lastAt`, poi chiave.
- **Contratto**: nuovo `TabSuggestion` in `suggestions/shared/types.ts` (`tabId`, `url`, `displayUrl`, `title`, `favicon`, `tabKind`, `spaceId`, `spaceName`, `spaceEmoji`, `inActiveSpace`, `loaded`) e `TabCandidate`/`TabCandidateSnapshot`.
- **UI**:
  - `SuggestionList.tsx`/`suggestions.css`: riga tab con favicon/globe, titolo, URL secondario solo nel pannello, badge `Switch` o `{emoji} {space}` nel pannello, marker minimo (emoji space o icona `swap`) nella sidebar; `aria-label` "Switch to tab: … (in …)"; solo token CSS.
  - `UrlBar.tsx`: su `kind === 'tab'` chiude editing e chiama `tabs.activate`.
  - `NewTabPanel.tsx`: su `kind === 'tab'` chiama `tabs.activate` (o `navigation.closeNewTab` se è già il tab attivo); l'hint del footer cambia da `Open` a `Switch` quando la riga selezionata è un tab.
  - `Settings.tsx`: sottotitolo aggiornato a "Saved tabs, local visits and searches, per profile".
- **Fuori scope**: apertura forzata dell'URL su un tab suggerito (⌘/⌥ Invio), matching sul nome delle cartelle, indicazione del tab agganciato nel side panel.

## Files

- `src/features/suggestions/shared/types.ts`, `main/matcher.ts`, `main/index.ts`, `renderer/SuggestionList.tsx`, `renderer/suggestions.css` (modified)
- `src/features/suggestions/main/tabMatcher.test.ts` (created)
- `src/app/main/index.ts` (modified)
- `src/features/navigation/renderer/UrlBar.tsx`, `NewTabPanel.tsx` (modified)
- `src/app/renderer/settings/Settings.tsx` (modified)
- `e2e/tests/suggestions.spec.ts` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint` (ESLint + licenze + token), `pnpm test` e `pnpm build` eseguiti in questo ambiente.
- `pnpm e2e` non eseguito qui (serve il Mac); aggiunto il caso di switch a un tab esistente in `e2e/tests/suggestions.spec.ts`.
