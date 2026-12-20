# Change

Aggiunge la cronologia di navigazione: Settings › History mostra le pagine visitate per profilo, raggruppate per giorno, con ricerca, filtro per profilo, rimozione della singola voce, cancellazione per intervallo e apertura in una nuova scheda. I dati stanno in `history.json`, solo in locale.

# Decisions

- Feature nuova `src/features/history` (main/renderer/shared, niente preload), dipendenze `profiles` e `shell`; i dati stanno in un `Store` dedicato su `history.json` (slice `history`, versione 1), separato da `state.json` e da `ViewState`, quindi escluso dalla sync senza toccare `sync/shared/scope.ts`. Ritardo di salvataggio 5000 ms e flush alla chiusura.
- Si registra ogni navigazione http(s) del frame principale; restore, reload e back/forward sono ignorati, le navigazioni in-page con URL diverso (route SPA) sono registrate (le sole-hash sono già filtrate dal tab manager). `isRecordableUrl` scarta schemi non web, URL non validi e oltre 4096 caratteri.
- Deduplica: se la voce più recente dello stesso profilo ha lo stesso URL ed è a meno di 5 minuti, si aggiorna `visitedAt` invece di aggiungere una riga.
- Conservazione: 90 giorni e massimo 5000 voci per profilo, con pulizia al caricamento e a ogni scrittura; favicon per origin salvate in `faviconsByOrigin` e rimosse quando restano orfane. Il titolo è troncato a 300 caratteri, la favicon accetta solo `data:image/` fino a 8192 caratteri.
- `history.query` ordina dal più recente, unisce i profili se `profileId` manca, filtra con sottostringa case-insensitive su titolo e URL, pagina con cursore `before` (default 100, massimo 500) e restituisce `nextBefore`.
- Comandi (categoria `Navigation`, scope `any`): `history.query`, `history.delete` (per ogni coppia profilo/URL rimasta senza voci chiama `suggestions.forgetUrl`), `history.clear` (conferma con `showMessage` come `statistics.clear`, poi pulisce anche i suggerimenti dello stesso profilo/intervallo con `suggestions.clear { profileId, since }`), `history.open` (delega a `navigation.openInSpace` e porta in primo piano la finestra principale). Il legame con `suggestions` passa da `ctx.commands.execute`, senza import tra feature.
- `suggestions.clear` accetta `since?: number` e cancella visite con `lastVisitAt >= since` e query con `lastUsedAt >= since`; nuovo comando `suggestions.forgetUrl { profileId, url }` che rimuove la visita normalizzata e pota le favicon orfane.
- Nuovo setting `historyEnabled` (default true, indipendente da `suggestionsEnabled` e `statisticsEnabled`, attivo anche con i suggerimenti spenti); fa parte dello slice `settings` (versione 5, migrazione che aggiunge `historyEnabled ?? true`), quindi viene sincronizzato; i dati della cronologia no. Spento, non registra nuove voci e lascia quelle esistenti.
- UI in `src/features/history/renderer`, montata in `Settings.tsx` come voce `History` dopo `Search`: interruttore `Save history`, filtro `Profile`, `Clear history` (`Last hour` / `Today` / `All time`) con `Clear…`, ricerca con debounce 200 ms, gruppi `Today` / `Yesterday` / data locale, righe con favicon, titolo, host, ora, emoji del profilo (con filtro `All profiles`) e pulsante `×` (`Remove from history`); click sulla riga apre la pagina; `Show more` usa `nextBefore`; aggiornamento su cambio filtri/ricerca, dopo rimozioni/cancellazioni e su `focus`/`visibilitychange`, senza polling. Stati vuoti `No history yet.`, `No results for "<q>".`, avviso `History is off. New pages aren't saved.`.
- `Settings.tsx`, `features.ts` (feature `history` dopo `statistics`), `eslint.config.mjs` (FEATURES e `FEATURE_DEPS`), README e `docs/architecture.md` aggiornati.

# Files

- `src/features/history/shared/types.ts` (created)
- `src/features/history/shared/types.test.ts` (created)
- `src/features/history/main/store.ts` (created)
- `src/features/history/main/store.test.ts` (created)
- `src/features/history/main/query.test.ts` (created)
- `src/features/history/main/index.ts` (created)
- `src/features/history/renderer/HistorySection.tsx` (created)
- `src/features/history/renderer/index.ts` (created)
- `src/features/history/renderer/history.css` (created)
- `src/features/suggestions/main/store.ts` (modified)
- `src/features/suggestions/main/index.ts` (modified)
- `src/features/suggestions/main/store.test.ts` (modified)
- `src/shared/common/types.ts` (modified)
- `src/shared/common/settings.ts` (modified)
- `src/shared/common/settings.test.ts` (modified)
- `src/features/shell/main/index.ts` (modified)
- `src/app/main/features.ts` (modified)
- `src/app/renderer/settings/Settings.tsx` (modified)
- `eslint.config.mjs` (modified)
- `src/features/sync/shared/scope.test.ts`, `src/features/sync/main/{apply,engine,payload}.test.ts` (modified: fixture `historyEnabled`)
- `e2e/tests/history.spec.ts` (created)
- `README.md`, `docs/architecture.md` (modified)

# Verification

- Sul server: `pnpm typecheck`, `pnpm lint` (licenses e color tokens inclusi), `pnpm test` (80 file, 477 test), `pnpm build` — tutti verdi.
- `pnpm e2e -- history.spec.ts` non eseguibile in questo ambiente Linux (Electron non parte: manca `libgtk-3.so.0`); lo spec `e2e/tests/history.spec.ts` è stato scritto ma va eseguito sul Mac con `pnpm e2e -- history.spec.ts`.
