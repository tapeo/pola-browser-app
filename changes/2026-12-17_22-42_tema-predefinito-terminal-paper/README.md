## Change

Terminal Paper è il tema predefinito per le nuove installazioni, in entrambi gli slot e in modalità sistema.

## Decisions

- `DEFAULT_THEMES_SLICE` in `slots.ts`: `mode: 'system'`, `lightId` e `darkId` = `terminal-paper`; vale solo per chi non ha già una slice `themes` salvata (installazioni nuove o stato mancante/corrotto).
- Le installazioni esistenti e la migrazione v1 restano invariate (`system` o selezione salvata).
- I default dei moduli in `themes/main/index.ts` usano `DEFAULT_THEME_ID` per coerenza.

## Files

- `src/features/themes/main/slots.ts` (modified)
- `src/features/themes/main/index.ts` (modified)
- `src/features/themes/main/slots.test.ts` (modified)
- `e2e/tests/themes.spec.ts` (modified)
- `docs/themes.md` (modified)

## Verification

- `pnpm typecheck`, `pnpm test` (82 file, 491 test), `pnpm lint` sul client: tutti verdi.
- E2E `themes.spec.ts -g "json file"` sul client dopo `pnpm build`: passato.
