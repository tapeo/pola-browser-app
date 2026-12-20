# Sezione Statistiche nelle impostazioni

## Change

Nuova sezione Statistics nelle impostazioni: tempo per sito e visite per oggi, ultimi 7 o 30 giorni, con barre giornaliere, primi otto siti, interruttore di registrazione e cancellazione con conferma.

## Decisions

- Feature `statistics` separata, con file proprio `statistics.json` (stesso schema di store atomico con backup); niente slice in `state.json` e niente dati in `ViewState`. Comandi: `statistics.summary`, `statistics.clear`.
- Host key: hostname lowercase senza un `www.` iniziale, solo http/https; niente path o query, niente eTLD+1.
- Tempo contato dal main con `Tracker` puro e delta `performance.now()` limitati a 10 s; si accredita solo l'intervallo il cui snapshot precedente era attivo. Attivo solo se: `statisticsEnabled` non e' false, finestra principale visibile, non ridotta a icona e in primo piano, scheda attiva caricata e non crashata con URL http(s), e `getSystemIdleTime() < 120` oppure scheda attiva audible.
- Settle immediato su eventi finestra (focus, blur, minimize, restore, show, hide), `tab.activated`, `active-tab-changed`, `tab.navigated` della scheda attiva, `settings.updated` con `statisticsEnabled`, `suspend` e `lock-screen` (pause), `resume` e `unlock-screen`. Tick di settle ogni 5 s, commit dei contatori in memoria ogni 60 s e su summary, clear, eliminazione profilo e quit.
- Visite: `tab.navigated` solo se non `isInPage`, `isRestore`, `isReload`, `isBackForward`; indipendenti dai suggerimenti della barra degli indirizzi.
- Retention 30 giorni, massimo 300 host al giorno per profilo (tengono i piu' tempo, poi piu' visite); favicon presa dai record delle schede e rimossa quando il host non compare piu' nei giorni conservati.
- Impostazione `statisticsEnabled` (default true) aggiunta alle settings con migrazione a versione 4.
- UI in `src/app/renderer/settings/StatisticsSection.tsx`, classi `stats-*` in `settings.css` con soli token (niente hex, controllato da `check-tokens.mjs`). Formato durata in `formatDuration.ts`.
- La cancellazione passa da `showMessage` con conferma; il pulsante mostra "Cleared" per 2 s come in Search.

## Files

- `src/features/statistics/shared/types.ts` (created)
- `src/features/statistics/main/host.ts` (created)
- `src/features/statistics/main/store.ts` (created)
- `src/features/statistics/main/tracker.ts` (created)
- `src/features/statistics/main/summary.ts` (created)
- `src/features/statistics/main/index.ts` (created)
- `src/features/statistics/main/host.test.ts` (created)
- `src/features/statistics/main/store.test.ts` (created)
- `src/features/statistics/main/tracker.test.ts` (created)
- `src/features/statistics/main/summary.test.ts` (created)
- `src/app/renderer/settings/StatisticsSection.tsx` (created)
- `src/app/renderer/settings/formatDuration.ts` (created)
- `src/app/renderer/settings/formatDuration.test.ts` (created)
- `src/app/renderer/settings/Settings.tsx` (modified)
- `src/app/renderer/settings/settings.css` (modified)
- `src/app/main/features.ts` (modified)
- `src/shared/common/settings.ts` (modified)
- `src/shared/common/settings.test.ts` (modified)
- `src/shared/common/types.ts` (modified)
- `src/features/shell/main/index.ts` (modified)
- `eslint.config.mjs` (modified)
- `docs/architecture.md` (modified)
- `README.md` (modified)

## Verification

- Sul Mac: `tsc -p tsconfig.node.json --noEmit && tsc -p tsconfig.web.json --noEmit`, `eslint .`, `check-licenses.mjs`, `check-tokens.mjs`, `vitest run` (52 file, 320 test passati).
- Non verificato su app reale: conteggio tempo con finestra/scheda reale e resa visiva della sezione.

Proposta di commit: `feat(statistics): add statistics section with per-site time and visits` (non committato).
