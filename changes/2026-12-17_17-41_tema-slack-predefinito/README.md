## Change

Il tema Slack importato dall'utente via JSON entra nell'app come tema integrato ed è la selezione predefinita in entrambi gli slot chiaro e scuro.

## Decisions

- Tema built-in `slack` (`src/features/themes/main/builtin/slack.ts`, `SLACK_RAW`), nome mostrato Slack, `appearance: 'system'` con varianti `light` e `dark` complete, `vibrancy: false`; primo in `BUILTIN_THEME_IDS` e in `BUILTIN_SOURCES`, così appare subito dopo System nelle liste.
- `DEFAULT_THEME_ID = 'slack'` in `tokens.ts`. `DEFAULT_THEMES_SLICE` e i valori iniziali di `lightId`, `darkId`, `resolvedId` usano `DEFAULT_THEME_ID`, con `mode: 'system'`: Nido segue ancora macOS per chiaro e scuro e usa la variante Slack corrispondente. System resta il tema speciale follow-macOS e la riserva di `pickSlotTheme`; nessuna modifica a `resolve.ts`, `slots.ts` e al renderer.
- Nessuna migrazione dello slice (resta versione 2): l'id integrato coincide con `slack` già salvato in `lightId` e `darkId`. `migrateThemesSlice` e `legacySelection` invariati.
- Con `slack` riservato, il file utente `slack.json` sul client diventa un errore `file:slack.json` via `uniqueUserThemeId`, come gli altri id riservati. Il contenuto vive nel built-in; il file va lasciato finché l'utente non decide se rimuoverlo.
- Quattro colori della variante light ritoccati per rispettare il tier `full` (3:1 dei `profile-*` su `chrome-bg`): `profile-orange` da `#e07b24` a `#d0701d`, `profile-yellow` da `#d9a514` a `#ad8310`, `profile-green` da `#2eb67d` a `#279c6b`, `profile-teal` da `#1fa5a0` a `#1d9894`. Gli stessi valori stanno in `colors` al livello alto. Il resto è il JSON dell'utente; `tab-unloaded-opacity` manca e usa il default.
- `contrast.test.ts`: `THEME_TIERS.slack = 'full'`; `builtins.test.ts` verifica il nuovo ordine, il tema e `DEFAULT_THEME_ID`; `files.test.ts` copre `uniqueUserThemeId('slack', 'slack.json', reserved)`.
- Il nome Slack è un marchio di terzi: per una distribuzione si può cambiare solo il nome mostrato senza toccare l'id.

## Files

- `src/features/themes/main/builtin/slack.ts` (created)
- `src/features/themes/main/tokens.ts` (modified)
- `src/features/themes/main/builtins.ts` (modified)
- `src/features/themes/main/index.ts` (modified)
- `src/features/themes/main/builtins.test.ts` (modified)
- `src/features/themes/main/contrast.test.ts` (modified)
- `src/features/themes/main/files.test.ts` (modified)
- `docs/themes.md` (modified)
- `README.md` (modified)
- `changes/2026-12-17_17-41_tema-slack-predefinito/README.md` (created)
