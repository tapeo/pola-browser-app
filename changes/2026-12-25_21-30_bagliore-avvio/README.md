## Change

When Pola starts, a soft band of light rises once through the main window.

## Decisions

- on by default, with a switch in Settings › Appearance
- a short-lived `WebContentsView` above the shell and the page, because a layer in the sidebar renderer would be hidden by the page view; it is raised again when a tab view is attached
- 400 ms, skipped if the layer does not load within 500 ms; never with the welcome window, in full screen or with reduced motion
- e2e runs skip it unless `POLA_E2E_MOTION=1`

## Files

- `src/features/shell/main/launchGlow.ts`, `launchGlow.test.ts`, `e2e/tests/launch-glow.spec.ts` (created)
- `e2e/tests/sidebar-touches.spec.ts` (created, covers copy address and the sliding selection)
- `src/features/shell/main/index.ts`, `src/features/tabs/main/manager.ts`, `src/features/onboarding/main/index.ts`, `src/app/main/bootstrap.ts` (modified)
- `src/features/themes/renderer/ThemeModeRow.tsx`, `src/shared/common/i18n/catalog-themes.ts`, `docs/features.md` (modified)
