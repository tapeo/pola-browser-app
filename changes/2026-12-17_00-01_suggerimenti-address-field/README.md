## Change

Mentre si digita nel campo indirizzo della sidebar o nel pannello New tab (⌘T), compare una lista minima di suggerimenti locali basata sulle query di ricerca passate e sui siti visitati del profilo corrente: massimo sei righe, stessi token e linguaggio visivo dell'interfaccia (niente titoli di sezione o badge), navigazione con frecce, Invio, Esc e mouse. Nuova feature `suggestions` con store dedicato `suggestions.json` (per profilo: visite, query, favicon per origin), ranking multi-token con frecency, estrazione delle query dai motori (Google, DuckDuckGo, Bing, custom), cattura dalle navigazioni dei tab, toggle e pulsante di pulizia in Settings › Search.

## Decisions

- **Nuova feature `suggestions`** (`shared/types.ts`, `main/{index,store,normalize,queryExtract,matcher}.ts`, `renderer/{index,useSuggestions,SuggestionList,suggestions.css}`); grafo aggiornato in `eslint.config.mjs` e `docs/architecture.md`: `suggestions -> profiles, shell`; `navigation -> tabs, profiles, shell, suggestions`. Nessun ciclo: `suggestions` riceve tutto via eventi di dominio e legge solo le impostazioni da `shell`.
- **Store dedicato** `suggestions.json` (`saveDelayMs: 2000`, flush in `stopSuggestions` su `before-quit`), separato da `state.json` per non rientrare nel broadcast di `ViewState`. Schema per profilo con `visits`, `queries`, `faviconsByOrigin`; cap 1000/400/300 con pruning a isteresi del 10% ordinato per frecency e recency; `profile.deleted` rimuove il profilo.
- **Filtri privacy e normalizzazione**: solo `http:`/`https:`, niente credenziali, massimo 512 caratteri, scarto degli URL con parametri sensibili (`token`, `code`, `session`, ...), rimozione di `#hash` e parametri di tracking (`utm_*`, `fbclid`, `gclid`, ...); le pagine SERP da cui si estrae una query non vengono salvate come visite.
- **Cattura**: `TabManager` emette `tab.navigated` (con `isReload`, `isBackForward`, `isRestore`, `isDocked`, `isInPage`) da `onNavigated` e `tab.metadata-updated` da `page-title-updated`, fallback di `did-stop-loading` e `refreshFavicon`; `pendingNav` traccia reload e back/forward (anche dal menu contestuale), `loadInitial` marca `restoring` per tab ripristinate o caricate all'avvio (saltate dalla cattura). `navigation.navigate` e `navigation.openInSpace` accettano `rawInput`/`inputKind` ed emettono `navigation.submitted`; `suggestions` registra subito le query e ricorda un "pending typed" per gli URL digitati (usato una volta al primo `tab.navigated`), evitando il doppio conteggio submit + did-navigate e deduplicando submit + SERP con una finestra di 5 secondi.
- **Ranking in main** con comando `suggestions.query` (`{ query, profileId, limit }`): matching multi-token AND senza distinzione accenti/maiuscole, boost per prefisso host (4) e URL (3) rispetto a inizio titolo/query (2.5), confine di parola (1.5) e sottostringa (0.8), moltiplicatore root (1.15 sugli URL radice con un solo token), frecency con emivita 14 giorni e `typedCount` pesato 1.5, bilanciamento morbido 4 siti + 2 query (o solo visite se l'input sembra host/URL), tie-breaking deterministico e deduplica della query identica. Niente lista in `ViewState`.
- **Renderer condiviso**: `useSuggestions` (debounce 30 ms + contatore di richiesta per scartare risposte fuori ordine), `useSuggestionSelection` e `SuggestionList` con varianti `compact` (sidebar) e `panel` (New tab). Nella `UrlBar` i suggerimenti compaiono solo dopo che l'utente modifica il testo (`dirty`), dropdown assoluto dentro `.url-bar` così resta confinato nella colonna della sidebar e sopra `.sidebar-scroll`; righe con `onMouseDown` `preventDefault` per non perdere il click contro l'`onBlur`; ARIA combobox/listbox/option; `Escape` chiude editing come prima.
- **New tab panel dinamico**: `.new-tab-panel` non ha più `height: 96` ma `min-height: 96px`, `.new-tab-input-row` fissata a 55px (`flex: 0 0 55px`), la lista suggerimenti vive tra input e footer, ResizeObserver misura la card e invia `navigation.setNewTabHeight` (`height` tra 96 e 600, non assegnabile, fuori da `ViewState`); `newTabPanelBounds(tab, cardHeight = 96)` clampa sempre `y >= tab.y` e `y + height <= tab.y + tab.height`; apertura/chiusura resettano l'altezza a 96 per non far lampeggiare il pannello. Il pannello mantiene `role="dialog"`, `role="combobox"` sull'input e riceve gli eventi UI `new-tab-focus`, `new-tab-profile`, `profile-menu-closed`; il menu del profilo mette in pausa la lista.
- **Impostazioni**: aggiunto `suggestionsEnabled` (default `true`) a `Settings`/`settingsSchema`, migrazione `settings` v1/v2 -> v3 (mantiene `false` espliciti) e slice `settings` portato a `version: 3` in shell; in Settings › Search uno `Switch` e un pulsante `Clear suggestions` (`suggestions.clear`). Con il toggle spento query e cattura non fanno nulla.
- **A schermo**: righe 28px in sidebar, 34px nel pannello, selezione neutra con `fill-2`, hover `fill-4`, favicon 16px o icona `globe`/`search`, URL secondario nascosto sotto 420px, solo token di `tokens.css` (nessun esadecimale).
- **Fuori scope (Fase 2)**: top sites a campo vuoto, rimozione di singole voci, switch-to-tab, icona di chiusura per riga.

## Files

- `src/features/suggestions/**` (created)
- `src/features/suggestions/main/*.test.ts` (created)
- `src/shared/common/types.ts`, `src/shared/common/settings.ts`, `src/shared/common/settings.test.ts`, `src/shared/common/constants.ts` (modified)
- `src/features/shell/main/index.ts` (modified)
- `src/features/tabs/main/manager.ts` (modified)
- `src/features/navigation/main/index.ts`, `src/features/navigation/main/panelBounds.ts`, `src/features/navigation/main/panelBounds.test.ts` (modified)
- `src/features/navigation/renderer/UrlBar.tsx`, `src/features/navigation/renderer/NewTabPanel.tsx` (modified)
- `src/app/renderer/newtab/newtab.css`, `src/app/renderer/settings/Settings.tsx` (modified)
- `src/app/main/features.ts`, `eslint.config.mjs`, `docs/architecture.md`, `README.md` (modified)
- `e2e/tests/suggestions.spec.ts` (not added yet: e2e in questo ambiente non eseguibile)

## Verification

- `pnpm typecheck`: passato.
- `pnpm lint` (ESLint, licenze, `check-tokens.mjs`): passato.
- `pnpm test` (Vitest): 33 file, 189 test passati, inclusi i nuovi test di normalizzazione, estrazione query, ranking, store e migrazione settings.
- `pnpm build`: passato.
- `pnpm e2e`: non eseguito in questo ambiente (Electron non parte come browser di test qui). Non verificati a vista: resa del pannello con suggerimenti in light/dark/temi, scroll su finestre molto basse, cambi di profilo durante la digitazione.
