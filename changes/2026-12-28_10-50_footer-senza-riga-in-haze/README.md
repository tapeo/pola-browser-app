## Change

Removed the separator line above the sidebar footer in the Haze theme.

## Decisions

- Haze was the only theme still coloring the footer's transparent top border, so the line came back only for Haze users after it was dropped from the base stylesheet.
- The rule and the `--haze-edge` variable it used are gone; the footer keeps the base transparent border, so no layout shifts.

## Files

- `src/features/themes/main/builtin/haze.ts` (modified)

## Verification

- `node scripts/check-tokens.mjs` and `vitest run src/features/themes` (179 passed) passed.
