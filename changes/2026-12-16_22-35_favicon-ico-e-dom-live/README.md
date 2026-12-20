## Change

La favicon viene ora risolta dal documento vivo del tab (non più dagli URL dell'evento `page-favicon-updated`, che può arrivare in ritardo da una pagina precedente) e decodifica anche le icone `.ico`, come quella di Google.

## Decisions

- `refreshFavicon` legge dal documento corrente i `<link rel~="icon">` e `apple-touch-icon`; usa `/favicon.ico` dell'origine solo se la pagina non dichiara icone. Esegue solo se `webContents.getURL()` coincide con `record.url`, così un evento o un fetch della pagina vecchia non può scrivere sul tab nuovo.
- Trigger: `did-finish-load`, `page-favicon-updated`, `did-navigate-in-page`; la favicon si svuota in `did-start-navigation` (cambio URL) e `openUrl`.
- `decodeFavicon` prova `nativeImage.createFromBuffer`, poi `icoToPng` (`ico.ts`) per gli `.ico` con payload DIB: seleziona l'immagine più grande, supporta 32/24/8 bit, converte in PNG con zlib e codice CRC proprio.
- I data URL delle icone vengono ancora usati direttamente; gli SVG non sono decodificabili da `nativeImage` e vengono saltati.

## Files

- `src/features/tabs/main/manager.ts` (modified)
- `src/features/tabs/main/favicon.ts` (created)
- `src/features/tabs/main/ico.ts` (created)
- `src/features/tabs/main/ico.test.ts` (created)
- `e2e/harness/server.ts` (modified)
- `e2e/tests/tabs.spec.ts` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test` (40 passed), `pnpm build`, `pnpm e2e e2e/tests/tabs.spec.ts` (6 passed) sul Mac.
