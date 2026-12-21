## Change

Corretto l'e2e della scheda privata: `execInTab` con `window.open(...)` restituiva l'oggetto Window non clonabile attraverso `app.evaluate`, quindi il test falliva con "An object could not be cloned".

## Decisions

- L'espressione restituisce `1` come gli altri `window.open` nei test e2e; il popup viene comunque aperto.

## Files

- `e2e/tests/private-browsing.spec.ts` (modified)

## Verification

- `pnpm e2e` completo sul client macOS.
