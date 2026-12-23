## Change

Adds **Glass** as the sixth built-in theme, after Dune: flat neutral gray surfaces (`#e8eaed` in light mode, `#202124` in dark mode), a graphite accent, system fonts and capsule shapes. Its `css` turns the address field and the bottom bar of the sidebar into refracting liquid glass with an SVG displacement filter, using the parameters of the kube.io Searchbox demo: refraction 0.70, blur 1.0, specular opacity 0.20 and specular saturation 4. System stays the default.

## Decisions

- `glass` is a built-in id (`BUILTIN_THEME_IDS`, therefore reserved); `glass.ts` carries light and dark variants, `appearance: 'system'` and `vibrancy: false`.
- A background veil in the center of the glass, behind text and icons, keeps tabs scrolling underneath from reading together with the address; it fades to nothing at the edges so the lens stays clear.
- The active tab, the active pinned tab and the New tab panel use a lighter glass; Settings and the pinned tabs at rest are flat. Page contents are not refracted: Pola draws them in separate views the theme CSS cannot reach.
- `layout.sidebar-order` places the address field above the tab list so the list scrolls under it. With reduced transparency the glass becomes opaque. Custom theme CSS must be on to show the glass.
- Contrast is checked at the `full` tier. The worst case measured with a title blurred behind the address field is 7.7:1, and 4.1:1 for the bottom icons.
- The onboarding window grows from 600 to 720 px high so the seven theme cards fit without scrolling.
- Like Dune, Glass appears in the website gallery as a built-in synced from the app, not as a `themes/glass.json` file.

## Files

- `src/features/themes/main/builtin/glass.ts` (created), `builtins.ts`, `tokens.ts` (modified)
- `src/features/themes/main/builtins.test.ts`, `contrast.test.ts`, `summaries.test.ts` (modified)
- `src/features/onboarding/renderer/themeChoice.ts`, `themeChoice.test.ts`, `src/features/onboarding/main/index.ts` (modified)
- `src/shared/common/i18n/catalog-onboarding.ts` (modified)
- `src/features/themes/main/guide-template.md`, `docs/design.md`, `docs/themes.md`, `docs/features.md` (modified)
- `e2e/tests/themes.spec.ts`, `e2e/tests/onboarding.spec.ts`, `e2e/theme-captures.mjs` (modified)

## Verification

- Client: `tsc` node + web, `eslint` on themes, onboarding and i18n, `check-tokens.mjs`, `vitest run` on themes, onboarding and shared (45 files, 314 tests), `electron-vite build`, Playwright `themes.spec.ts` + `onboarding.spec.ts` (14 passed), `node e2e/theme-captures.mjs` (Glass captured in light and dark).
- Not run: media bar and download bar with Glass; Windows and Linux; the onboarding step in German and French on screen; the website sync and the release.
