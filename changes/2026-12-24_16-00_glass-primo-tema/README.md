## Change

Glass è il primo tema integrato dopo System, in Impostazioni e nel benvenuto.

## Decisions

- L'ordine dei temi integrati viene da `BUILTIN_SOURCES`; `BUILTIN_THEME_IDS` deve avere lo stesso ordine.
- System resta il predefinito.

## Files

- `src/features/themes/main/{builtins.ts,tokens.ts,builtins.test.ts}`
- `src/features/themes/main/guide-template.md`
- `docs/{design.md,themes.md}` (design.md è generato dal template)
