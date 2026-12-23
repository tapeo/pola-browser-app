## Change

Adds **Dune** as the fifth built-in theme, after Dusk: ivory and slate surfaces with a clay accent, serif titles and a paper-cut landscape painted by its `css` (clay hills at the bottom of the sidebar and settings navigation, a sun or moon on the empty window, pebble-shaped Essentials with their own tint, a raised active tab and a round send button on the New tab panel). System stays the default.

## Decisions

- `dune` is a built-in id (`BUILTIN_THEME_IDS`, therefore reserved); `dune.ts` is the Dune theme with light and dark variants, `appearance: 'system'` and `vibrancy: false`.
- The accent is `#b5532f` in light mode (4.26:1 or more on ivory) and `#d97757` in dark mode; Dune is checked at the `full` contrast tier like Dusk and Haze.
- The landscape and pebbles need Custom theme CSS; without it Dune keeps its colors and metrics.
- Settings titles use the serif font on both `h2` and `h3`, so section titles such as "Theme" and the selected theme name match.
- With five built-ins the onboarding theme step uses a 3 × 2 grid and System is a normal card (the full-width `system` card style is removed).
- Dune is also a built-in in the website gallery, synced from the app, not a `themes/dune.json` file.

## Files

- `src/features/themes/main/builtin/dune.ts` (created), `builtins.ts`, `tokens.ts` (modified)
- `src/features/themes/main/builtins.test.ts`, `contrast.test.ts`, `summaries.test.ts` (modified)
- `src/features/onboarding/renderer/ThemeStep.tsx`, `onboarding.css`, `themeChoice.ts`, `themeChoice.test.ts` (modified)
- `src/shared/common/i18n/catalog-onboarding.ts` (modified)
- `src/features/themes/main/guide-template.md`, `docs/design.md`, `docs/themes.md`, `docs/features.md` (modified)
- `e2e/tests/themes.spec.ts`, `e2e/tests/onboarding.spec.ts`, `e2e/theme-captures.mjs` (modified)

## Verification

- Client: `tsc` node + web, `eslint` on themes, onboarding and i18n, `check-tokens.mjs`, `vitest run` on themes, onboarding and shared (45 files, 314 tests), `electron-vite build`, Playwright `themes.spec.ts` + `onboarding.spec.ts` (14 passed), `node e2e/theme-captures.mjs` (Dune captured in light and dark).
- Not run: onboarding step in German and French on screen; Windows and Linux; the website sync, the version bump and the release.
