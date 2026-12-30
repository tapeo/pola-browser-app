## Change

The switches of the Glass theme had an oval knob off centre inside the track: Glass CSS forced `width: 24px` on the knob while the base rule kept the 1px top and left inset, so the knob sat high and its right inset on the on state was 3px against 1px on the left.

## Decisions

- Glass keeps the wide 24px capsule knob; the override now centres it with `left` and `top` computed from `--switch-width`, `--switch-knob-travel`, `--switch-height` and `--switch-knob-size` (2px margins for the current metrics 40x20 knob 24x16 travel 12).
- No change to the base switch rule or tokens: default themes are symmetric with the 1px inset.
- E2E `themes: cards apply a theme to one slot or to every supported slot` checks with Glass active that every settings switch knob has equal top/bottom insets and the nearest horizontal inset equal to the vertical one.

## Files

- `src/features/themes/main/builtin/glass.ts` (modified)
- `e2e/tests/themes.spec.ts` (modified)

## Verification

On the client: `vitest run` (all passed), both `tsc --noEmit` projects, `eslint .`, Playwright `themes.spec.ts` (7) passed.
