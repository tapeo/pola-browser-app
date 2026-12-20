## Change

La favicon ora ripiega sempre su `/favicon.ico` dell'origine, salta gli SVG prima del download, non cancella più un'icona valida quando il recupero finale fallisce e ogni download scade dopo 8 secondi.

## Decisions

- `faviconCandidates` (`src/features/tabs/main/favicon-candidates.ts`) mette sempre `origin + '/favicon.ico'` in coda, anche se la pagina dichiara altre icone o la sonda DOM fallisce, senza duplicati; gli URL `.svg` e `data:image/svg` sono scartati.
- `FAVICON_LINKS_SCRIPT` salta i link con `type` SVG o estensione `.svg`; `loadFavicon` scarta `image/svg` dal `content-type` senza leggere il body.
- `RuntimeEntry.faviconFoundGeneration` ricorda la navigazione in cui l'icona è stata trovata: `did-finish-load` salta il recupero se l'icona della navigazione corrente c'è già; `settleFaviconRequest` non azzera più `record.favicon`, ci pensa `did-start-navigation` al cambio URL.
- `profileSession.fetch` usa `AbortSignal.timeout(8000)`.
- Test server e2e: `/favicon-none` rende 404 `/favicon.ico` per simulare un sito senza icona; `/favicon-svg-only` dichiara solo SVG e verifica il ripiego su `/favicon.ico`.

## Files

- `src/features/tabs/main/manager.ts` (modified)
- `src/features/tabs/main/favicon-candidates.ts` (created)
- `src/features/tabs/main/favicon-candidates.test.ts` (created)
- `e2e/harness/server.ts` (modified)
- `e2e/tests/tabs.spec.ts` (modified)

## Verification

- Sul Mac: `npm run typecheck`, `npm run lint`, `npm test` (132 passed), `npm run build`, `npm run e2e -- e2e/tests/tabs.spec.ts` (8 passed).
