## Change

La favicon di un tab ora si aggiorna a ogni navigazione: viene svuotata quando la pagina non ne ha una, il primo URL utilizzabile della lista viene salvato e le risposte asincrone di documenti precedenti vengono scartate.

## Decisions

- `RuntimeEntry` tiene `faviconGeneration` (incrementata a ogni navigazione principale non same-document e in `openUrl`) e `faviconRequestId` (incrementato a ogni `page-favicon-updated`): un fetch che termina dopo un'altra navigazione o dopo un evento più recente non scrive nel record.
- `did-start-navigation` svuota `record.favicon` se l'URL cambia; `openUrl` la svuota sempre.
- `storeFavicon` prova in ordine tutti gli URL di `favicons` finché uno decodifica (`.ico` non decodificabile viene saltato, i PNG successivi funzionano).
- Rimosso il filtro `url.length < 60`: scartava URL favicon legittimi corti (localhost, domini brevi) e data URL compatti; la validità dei data URL resta verificata con `nativeImage`.
- `TabIcon` rimuove lo stesso limite di 60 caratteri.

## Files

- `src/features/tabs/main/manager.ts` (modified)
- `src/features/spaces/renderer/TabIcon.tsx` (modified)
- `e2e/harness/server.ts` (modified)
- `e2e/tests/tabs.spec.ts` (modified)

## Verification

- `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm build` e `pnpm e2e e2e/tests/tabs.spec.ts` (5 passed) sul Mac.
