## Change

The welcome setup asks for the tab style (sidebar or at the top) as its second step, so the choice is made on first launch.

## Decisions

- New onboarding step id `tab-layout` between `import` and `theme`; `WELCOME_STEP_COUNT` is 5.
- The step writes `shell.updateSettings { tabLayout }` directly, like the Appearance selector: the choice applies at once and the main window switches layout.
- Default stays `sidebar`; skipping the step or not touching it keeps the sidebar.
- The copy lives in the onboarding catalog (5 locales); the Welcome row description now names the tab style too.

## Files

- `src/features/onboarding/shared/types.ts`, `shared/steps.ts`, `shared/steps.test.ts` (modified)
- `src/features/onboarding/renderer/TabLayoutStep.tsx` (created), `WelcomeTour.tsx`, `onboarding.css`, `WelcomeTourRow.tsx` (modified)
- `src/shared/common/i18n/catalog-onboarding.ts` (modified)
- `docs/features.md` (modified)
- `changes/2026-12-29_14-10_onboarding-stile-schede/README.md` (created)

## Verification

- `pnpm typecheck`, `pnpm lint` and the onboarding, i18n and theme hook tests passed on the Mac.
- Proposed commit: `feat(onboarding): let the user pick the tab style`
