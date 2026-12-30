## Change

Settings › Appearance now shows three appearance mode cards and a grid of theme cards with light and dark orbs, so both slots and their active selection are visible at a glance instead of the old tabs, slider and details block.

## Decisions

- Appearance mode is chosen with the `system` / `light` / `dark` radio cards above the grid (same `themes.setMode`). The `Appearance` row was removed from `ThemeModeRow`.
- Each theme card shows one orb per slot in `supports`. Clicking an orb calls `themes.select({ id, slot })`; clicking the card background or the theme name calls `themes.select({ id })` for every supported slot.
- The active orb for a slot has a ring and a badge (sun for light, moon for dark). With a fixed mode the other slot's ring and badge are dimmed; with `Match system` both are full accent.
- `ThemeSlider.tsx` and `ThemeDetails.tsx` are gone; new files are `AppearanceCards.tsx`, `ThemeCard.tsx` and `ThemeOrb.tsx`. `themeSelection.ts` keeps only `orderThemes`, `selectedThemeId`, `otherSlot` and `supportLabel`.
- Error themes are listed below the grid in `.theme-broken` rows with Edit and Remove. Selected warning themes show their issues in `.theme-warning` boxes.
- `New theme` / `Paste JSON` sit next to the Themes heading; `More themes`, `Theme guide` and `Open themes folder` are plain links below the grid.
- New metric tokens: `theme-grid-min-width` (172), `theme-orb-size` (44), `theme-orb-badge-size` (18). Regenerate `tokens.generated.css` and the metric table in `docs/themes.md`; no raw px in CSS.
- New icon keys `sun` and `moon` live in `ICON_KEYS` / `DEFAULT_ICONS`.
- Orb and badge rules force `corner-shape: round` so themes with bevel or squircle corners do not deform circles.

## Files

- `src/features/themes/renderer/AppearanceCards.tsx` (created)
- `src/features/themes/renderer/ThemeCard.tsx` (created)
- `src/features/themes/renderer/ThemeOrb.tsx` (created)
- `src/features/themes/renderer/ThemePicker.tsx` (modified)
- `src/features/themes/renderer/ThemesSection.tsx` (modified)
- `src/features/themes/renderer/ThemeModeRow.tsx` (modified)
- `src/features/themes/renderer/themeSelection.ts` (modified)
- `src/features/themes/renderer/themeSelection.test.ts` (modified)
- `src/features/themes/renderer/ThemeSlider.tsx` (deleted)
- `src/features/themes/renderer/ThemeDetails.tsx` (deleted)
- `src/app/renderer/settings/settings.css` (modified)
- `src/features/themes/main/token-registry.ts` (modified)
- `src/features/themes/main/guide-template.md` (modified)
- `src/shared/common/icons.ts` (modified)
- `src/shared/common/i18n/catalog-themes.ts` (modified)
- `src/shared/renderer/ui/tokens.generated.css` (modified, regenerated)
- `docs/design.md` (modified, regenerated)
- `docs/themes.md` (modified)
- `e2e/tests/themes.spec.ts` (modified)

## Verification

On the client: `vitest run` (1379 passed), both `tsc --noEmit` projects, `eslint .`, `check-tokens.mjs`, Playwright `themes.spec.ts` (7), `onboarding.spec.ts` and `framed-content.spec.ts` (12) all pass.
