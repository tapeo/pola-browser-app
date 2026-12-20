## Change

Aggiunta la feature `license`: Settings › License attiva la chiave ricevuta dopo l'acquisto con Dodo Payments e la ricontrolla in background. La chiave e l'istanza di attivazione restano in `license.json` (chiave cifrata con `safeStorage`), fuori da `state.json` e dalla sincronizzazione Google Drive.

## Decisions

- **API pubbliche Dodo**: `POST /licenses/activate`, `/licenses/validate`, `/licenses/deactivate` senza `Authorization`; build di sviluppo e test su `test.dodopayments.com`, build pacchettizzate su `live.dodopayments.com`, override con `POLA_LICENSE_SERVER`.
- **Stato**: `not_activated`, `active`, `needs_connection`, `revoked`. Una risposta `valid: false` (o `404` su validate) revoca e cancella la chiave; errori di rete e 5xx non cambiano il record e valgono come non verificato.
- **Tolleranza offline**: 14 giorni dall'ultima verifica riuscita; orologio spostato indietro di oltre un giorno richiede connessione. Ricontrollo dopo 3 secondi dall'avvio e ogni 24 ore.
- **UI**: Settings › License mostra stato, chiave mascherata, email, nome del Mac, ultima verifica, Verify now, Deactivate this Mac e Buy a license. Il controllo è lato client e non blocca navigazione o funzioni.
- **Test/E2E**: trasporto iniettabile con `setLicenseTransport` e `clearLicenseTestState`; test unitari per policy, client Dodo, vault e motore.

## Files

- `src/features/license/shared/constants.ts` (created)
- `src/features/license/main/dodo.ts` (created)
- `src/features/license/main/policy.ts` (created)
- `src/features/license/main/vault.ts` (created)
- `src/features/license/main/store.ts` (created)
- `src/features/license/main/engine.ts` (created)
- `src/features/license/main/index.ts` (created)
- `src/features/license/main/dodo.test.ts` (created)
- `src/features/license/main/policy.test.ts` (created)
- `src/features/license/main/vault.test.ts` (created)
- `src/features/license/main/engine.test.ts` (created)
- `src/features/license/renderer/LicenseSection.tsx` (created)
- `src/features/license/renderer/useLicense.ts` (created)
- `src/features/license/renderer/index.ts` (created)
- `src/shared/common/types.ts` (modified)
- `src/app/main/features.ts` (modified)
- `src/app/main/bootstrap.ts` (modified)
- `src/app/renderer/settings/Settings.tsx` (modified)
- `eslint.config.mjs` (modified)
- `docs/architecture.md`, `docs/building.md`, `README.md` (modified)

## Verification

`pnpm typecheck`, `pnpm lint`, `pnpm test` (114 file, 740 test) puliti.
