## Change

Aggiunta una sezione Debug nascosta in Settings, attivata cliccando cinque volte di seguito il valore della versione in Settings › About. Per ora contiene azioni per provare gli stati del trial di licenza: Fresh trial, 3 days left, 1 day left, Trial expired e Reset trial. Le azioni cancellano l'eventuale licenza attiva e spostano `trialStartedAt` in `license.json`, aggiornando subito Settings › License e l'avviso nella sidebar.

## Decisions

- **Nascosta di default**: la voce Debug compare nella barra laterale di Settings dopo cinque clic ravvicinati (entro 1,5 s) sul valore della versione in About; ripetendo il gesto sparisce. La scorciatoia da tastiera è stata evitata perché ⌥⌘D su macOS apre il dizionario. Nessuna voce nel menu macOS e nessuna persistenza tra finestre.
- **Comandi**: `license.debug.setTrialDaysAgo` (numero di giorni fa, con validazione) e `license.debug.resetTrial`; il menu chiama i comandi tramite `invokeOrThrow`, quindi è estendibile con future azioni di debug.
- **Effetto**: `debugSetTrialDaysAgo` pulisce la licenza attiva (mantenendo `trialStartedAt` aggiornato) e azzera `revoked`, così lo stato trial è visibile anche se prima c'era una licenza.

## Files

- `src/app/renderer/settings/DebugSection.tsx` (created)
- `src/app/renderer/settings/Settings.tsx` (modified)
- `src/features/license/main/engine.ts` (modified)
- `src/features/license/main/index.ts` (modified)
- `src/features/license/main/engine.test.ts` (modified)
- `docs/architecture.md` (modified)

## Verification

`pnpm typecheck`, `pnpm lint`, `pnpm test` (114 file, 744 test) puliti.
