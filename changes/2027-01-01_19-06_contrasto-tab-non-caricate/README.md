## Change

Unloaded tab titles in the sidebar now keep readable contrast: `tab-unloaded-opacity` defaults to 0.70 and the contrast test requires 4.5:1 for every theme, with the favicon dimmed further through an internal `--tab-unloaded-icon-opacity`.

## Decisions

- `tab-unloaded-opacity` is now the title opacity; the favicon (and the strip pinned tab and the cancelled download icon) uses `--tab-unloaded-icon-opacity`, a CSS-only variable in `tokens.css`, not a registry token: `max(0.55, calc(1 - (1 - var(--tab-unloaded-opacity)) * 1.5))`. At 0.70 it gives 0.55, at 1 it gives 1, so `tab-unloaded-opacity: 1` still turns dimming off for both.
- Unloaded tab text must reach 4.5:1 in every tier, no longer 3:1 outside `strict`. The test now also checks System's fallback colors in both modes and the sidebar backgrounds (gradient stops included).
- Glass sets `tab-unloaded-opacity` 0.68 (was 0.6, 4.14:1 in light mode); Dune 0.62, High contrast 0.65 and Haze dark 0.72 stay, they pass 4.5:1.
- Folder rows, Tab panel rows and essential tiles keep the old token; do not dim their titles with the icon variable.
- Comparison captures in this folder come from `capturePage` with the sidebar root painted `var(--window-bg)`: System's vibrancy is not in the PNG, so they show the contrast on a fixed gray, not the desktop rendering.

## Files

- `src/features/themes/main/token-registry.ts`, `src/shared/renderer/ui/tokens.generated.css`, `src/shared/renderer/ui/tokens.css` (modified)
- `src/app/renderer/sidebar/sidebar.css`, `src/app/renderer/sidebar/topbar.css`, `src/app/renderer/downloads/downloads.css` (modified)
- `src/features/themes/main/builtin/glass.ts` (modified)
- `src/features/themes/main/contrast.test.ts` (modified)
- `src/features/themes/main/guide-template.md`, `docs/design.md`, `docs/themes.md` (modified)
- `changes/2027-01-01_19-06_contrasto-tab-non-caricate/before-system-light.png`, `after-system-light.png`, `after-system-dark.png`, `after-glass-light.png` (created)

## Verification

`pnpm test` (223 files, 1389 tests), `pnpm typecheck`, `pnpm lint` and `pnpm build` passed. Captures were taken from the 1.13.0 build for `before` and from the rebuilt app for `after`, on System light, System dark and Glass light.
