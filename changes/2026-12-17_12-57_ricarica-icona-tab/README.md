## Change

Aggiunta la voce «Reload icon» nel menu contestuale delle schede della sidebar e dei cerchi Essentials: recupera e salva la favicon anche per le schede non caricate, senza aprirle.

## Decisions

- Unica funzione `TabManager.reloadIcon(tabId)`: se la scheda ha un webContents forza `refreshFavicon(tabId, true, true)` (bypassa il salto quando l'icona è già nota); altrimenti `recoverIcon` guarda prima la cache `faviconsByOrigin` dei suggerimenti (provider iniettato da `app/main` con `setFaviconCacheProvider`, così tabs non dipende da suggestions), poi scarica l'HTML con la sessione del profilo (senza script, max 1 MB, timeout 8 s), legge `<link rel=icon…>` con `declaredIconsFromHtml` e prova `faviconCandidates` (`loadFavicon` valida e scarta SVG).
- `applyFavicon` centralizza la scrittura di `favicon` e `pinnedFavicon`: oltre che a URL pinnato esatto, salva l'icona pinned se `pinnedFavicon` è vuota e `record.url` è dello stesso origin dell'URL pinnato (`sameOrigin` ora in `shared/common/url.ts`).
- Durante il recupero si usa `runtime.faviconPending` (anello nella sidebar); se non si trova nulla resta il globo, nessun messaggio d'errore. Le richieste stantie restano scartate da `faviconRequestId`/`faviconGeneration`.
- Voce abilitata quando la scheda ha un URL o un URL pinnato; comando `tabs.reloadIcon` registrato in tabs.

## Files

- `src/features/tabs/main/manager.ts` (modified)
- `src/features/tabs/main/favicon-html.ts` (created)
- `src/features/tabs/main/favicon-html.test.ts` (created)
- `src/features/tabs/main/index.ts` (modified)
- `src/features/suggestions/main/index.ts` (modified)
- `src/features/spaces/main/index.ts` (modified)
- `src/features/spaces/main/state.ts` (modified)
- `src/shared/common/url.ts` (modified)
- `src/app/main/index.ts` (modified)
- `README.md` (modified)

## Verification

- Sul Mac (`~/projects/nido`): `pnpm typecheck`, `pnpm lint`, `pnpm test` (40 file, 240 test) puliti. E2E non eseguita.
