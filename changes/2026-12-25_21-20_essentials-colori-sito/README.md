## Change

An option paints the ring of the open essential with the colors of its site icon.

## Decisions

- off by default, in Settings › Appearance; the ring is a separate element that follows the theme's shape, at the theme's width with a 1.5 px minimum, so Glass and Haze get a thin ring they did not have
- colors come from the stored favicon (not the live one, which may carry a counter), 32×32, cached in memory; icons with under 10% of colored pixels or that cannot be read keep the theme's ring; crashed tabs keep their border
- `essentialsSiteColors` and `launchGlow` are optional settings with no slice version bump: a bump would make older Pola stop syncing; an older version may reset them
- the color formula is from Cra (MIT); its notice is appended by `scripts/generate-notices.mjs`

## Files

- `src/features/spaces/renderer/siteColors.ts`, `siteColors.test.ts`, `SiteRing.tsx` (created)
- `src/features/spaces/renderer/EssentialsGrid.tsx`, `src/features/themes/renderer/ThemeModeRow.tsx` (modified)
- `src/shared/common/settings.ts`, `types.ts`, `settings.test.ts`, `i18n/catalog-themes.ts` (modified)
- `src/features/shell/main/index.ts`, `src/app/renderer/sidebar/sidebar.css` (modified)
- `scripts/generate-notices.mjs`, `THIRD_PARTY_NOTICES.md`, `docs/features.md` (modified)
