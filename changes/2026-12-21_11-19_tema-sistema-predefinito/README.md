# Change

Tema predefinito per le nuove installazioni passato da Haze a System: l'onboarding permette comunque di scegliere un tema e le impostazioni di cambiarlo.

# Decisions

- `DEFAULT_THEME_ID` in `src/features/themes/main/slots.ts` è `SYSTEM_THEME_ID` (`'system'`), quindi `DEFAULT_THEMES_SLICE` usa `lightId: 'system'` e `darkId: 'system'` con `mode: 'system'`.
- Haze resta il tema tra i featured e resta il mapping del vecchio id ritirato `classic-blue`.
- Documentazione aggiornata in `guide-template.md`, `docs/themes.md` e `docs/design.md`: System è dichiarato predefinito, Haze non più.

# Files

- `src/features/themes/main/slots.ts` (modified)
- `src/features/themes/main/slots.test.ts` (modified)
- `src/features/themes/main/guide-template.md` (modified)
- `docs/themes.md`, `docs/design.md` (modified)
- `e2e/tests/themes.spec.ts` (modified)
- `changes/2026-12-21_11-19_tema-sistema-predefinito/README.md` (created)

# Verification

Sul client: `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm vitest run src/features/themes src/features/onboarding src/shared/common/themeCatalog.test.ts` (24 file, 174 test) e `pnpm e2e tests/themes.spec.ts tests/onboarding.spec.ts` (11 test) passati.
