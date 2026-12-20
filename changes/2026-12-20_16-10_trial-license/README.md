## Change

Aggiunto il trial gratuito di 7 giorni e gli avvisi di licenza: la prima apertura senza chiave salva `trialStartedAt` in `license.json`; Settings › License mostra i giorni rimasti e, a trial scaduto, un avviso con il campo per attivare la chiave. Dopo la scadenza Pola non blocca navigazione o funzioni.

## Decisions

- **Trial**: 7 giorni di calendario dal primo avvio della versione con licenza (anche per chi aggiorna). La data resta in `license.json` e non viene cancellata da attivazione o disattivazione, quindi il trial non riparte.
- **Fine trial**: solo avviso, nessun blocco: banner in Settings › License e pastiglia nella sidebar (`Trial ended`) che apre Settings › License. Stesso avviso per licenza revocata o da verificare.
- **Sidebar**: negli ultimi 3 giorni del trial compare `Trial ends in N days`; cliccandola si apre Settings › License.
- **Onboarding**: nel passo Import compare il link `I already have a license` che apre Settings › License.
- **Stati**: `LicenseStatus` aggiunge `trial` e `trial_expired`; `license.json` aggiunge `trialStartedAt` e `revoked`.
- **Niente flag di build**: il trial e il controllo sono in tutte le build, senza una pipeline speciale per chi compila dai sorgenti.

## Files

- `src/features/license/shared/constants.ts` (modified)
- `src/features/license/main/policy.ts`, `policy.test.ts` (modified)
- `src/features/license/main/store.ts` (modified)
- `src/features/license/main/engine.ts`, `engine.test.ts` (modified)
- `src/features/license/renderer/LicenseSection.tsx` (modified)
- `src/features/license/renderer/LicenseNotice.tsx` (created)
- `src/features/license/renderer/index.ts` (modified)
- `src/shared/common/types.ts` (modified)
- `src/app/renderer/sidebar/Sidebar.tsx`, `sidebar.css` (modified)
- `src/app/renderer/settings/settings.css` (modified)
- `src/features/shell/main/index.ts` (modified)
- `src/features/onboarding/renderer/ImportStep.tsx`, `onboarding.css` (modified)
- `docs/architecture.md`, `docs/building.md`, `README.md` (modified)

## Verification

`pnpm typecheck`, `pnpm lint`, `pnpm test` (114 file, 743 test) puliti.
