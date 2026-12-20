## Change

Slack resta tra i temi integrati ma non è più la selezione predefinita: la selezione predefinita torna System in entrambi gli slot.

## Decisions

- Rimossi `DEFAULT_THEME_ID` e il suo uso in `DEFAULT_THEMES_SLICE` e nei valori iniziali di `lightId`, `darkId`, `resolvedId`: tornano `SYSTEM_THEME_ID` con `mode: 'system'`. Un'installazione nuova parte con System in chiaro e scuro.
- Il tema built-in `slack` resta in `builtin/slack.ts`, primo in `BUILTIN_THEME_IDS` e in `BUILTIN_SOURCES`, con i quattro colori ritoccati e il tier `full`. La selezione già salvata sul client (`lightId`/`darkId = 'slack'`) continua a puntare al built-in.
- `builtins.test.ts` verificava `DEFAULT_THEME_ID`; ora controlla solo che Slack sia un built-in valido per entrambi gli slot.
- `docs/themes.md` e `README.md`: System torna descritto come default, Slack come built-in che supporta entrambi gli slot, nessuna frase su Slack predefinito. La correzione sostituisce la parte sul default della entry `2026-12-17_17-41_tema-slack-predefinito`.

## Files

- `src/features/themes/main/tokens.ts` (modified)
- `src/features/themes/main/index.ts` (modified)
- `src/features/themes/main/builtins.test.ts` (modified)
- `docs/themes.md` (modified)
- `README.md` (modified)
- `changes/2026-12-17_17-47_tema-slack-builtin/README.md` (created)
